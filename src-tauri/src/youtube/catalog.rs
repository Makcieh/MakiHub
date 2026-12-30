use super::{check_cancel, json, Client, Res, Value};
use std::collections::{HashMap, HashSet};
pub(super) struct Api {
    pub client: Client,
    pub token: String,
}
pub(super) fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 150
        && id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
}
fn items(page: &Value) -> Res<&[Value]> {
    page["items"]
        .as_array()
        .map(Vec::as_slice)
        .ok_or_else(|| "YouTube returned incomplete playlist details. Retry sync.".into())
}
fn next(page: &Value, seen: &mut HashSet<String>) -> Res<Option<String>> {
    let Some(token) = page["nextPageToken"].as_str().filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    if !seen.insert(token.to_owned()) {
        return Err("YouTube repeated a page. Please retry sync.".into());
    }
    Ok(Some(token.to_owned()))
}
fn video_id(item: &Value) -> Option<&str> {
    item["contentDetails"]["videoId"]
        .as_str()
        .filter(|id| id.len() == 11 && valid_id(id))
}
fn title_match(title: &str) -> bool {
    title.to_ascii_lowercase().contains("music")
}
const UNAVAILABLE: &str = "This playlist is unavailable for the selected account.";
fn search_text(text: &str) -> String {
    text.trim()
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}
fn search_results(page: &Value, cursor: &str) -> Res<Value> {
    let mut seen = HashSet::new();
    let mut tracks = vec![];
    let rows = page["items"]
        .as_array()
        .ok_or("YouTube returned incomplete search results.")?;
    for item in rows {
        let Some(video) = item["id"]["videoId"].as_str() else {
            continue;
        };
        if video.len() != 11 || !valid_id(video) {
            continue;
        }
        let snippet = &item["snippet"];
        let title = search_text(snippet["title"].as_str().unwrap_or(""));
        if title.is_empty() || !seen.insert(video) {
            continue;
        }
        let artist = search_text(snippet["channelTitle"].as_str().unwrap_or("YouTube"));
        tracks.push(json!({"video":video,"title":title,"artist":artist}));
    }
    let next = page["nextPageToken"]
        .as_str()
        .filter(|s| *s != cursor && s.len() <= 1024)
        .unwrap_or("");
    Ok(json!({"tracks":tracks, "next":next}))
}
impl Api {
    pub async fn search(&self, query: &str, cursor: &str) -> Res<Value> {
        let page = self
            .page(
                "search",
                &[
                    ("part", "snippet"),
                    ("type", "video"),
                    ("q", query),
                    ("videoEmbeddable", "true"),
                    ("videoSyndicated", "true"),
                    ("maxResults", "15"),
                    (
                        "fields",
                        "nextPageToken,items(id/videoId,snippet(title,channelTitle))",
                    ),
                ],
                cursor,
            )
            .await?;
        search_results(&page, cursor)
    }
    async fn page(&self, resource: &str, params: &[(&str, &str)], cursor: &str) -> Res<Value> {
        check_cancel()?;
        let mut request = self
            .client
            .get(format!("https://www.googleapis.com/youtube/v3/{resource}"))
            .bearer_auth(&self.token)
            .query(params);
        if !cursor.is_empty() {
            request = request.query(&[("pageToken", cursor)])
        }
        let response = request
            .send()
            .await
            .map_err(|_| "Can't reach YouTube. Check your connection and try again.")?;
        let status = response.status().as_u16();
        let payload = response
            .json::<Value>()
            .await
            .map_err(|_| "Unexpected YouTube response.")?;
        if status != 200 {
            let reason = payload["error"]["errors"][0]["reason"]
                .as_str()
                .unwrap_or("");
            return Err(match reason{
       "accessNotConfigured"|"serviceDisabled"=>"Enable YouTube Data API v3 for the Google Cloud project, then retry.",
       "quotaExceeded"|"dailyLimitExceeded"|"rateLimitExceeded"=>"The YouTube API limit was reached. Try again later.",
       "youtubeSignupRequired"=>"Choose a Google account with a YouTube channel.",
       "playlistItemsNotAccessible"|"playlistNotFound"|"playlistOperationUnsupported"=>UNAVAILABLE,
       _ if status==401=>"YouTube access expired. Sign in again.",
       _ if status==403=>"YouTube denied access. Check that the API is enabled and read-only access is granted.",
       _ if status==429=>"YouTube is busy. Try again later.",
       _ if resource=="search"=>"YouTube search is unavailable. Try again later.",
       _=>"YouTube could not load this library. Try again later."
      }.into());
        }
        Ok(payload)
    }
    async fn entries(&self, id: &str, cursor: &str, tracks: bool) -> Res<Value> {
        let (part, fields) = if tracks {
            (
                "contentDetails,snippet",
                "nextPageToken,items(contentDetails/videoId,snippet(title,videoOwnerChannelTitle))",
            )
        } else {
            (
                "contentDetails",
                "nextPageToken,items(contentDetails/videoId)",
            )
        };
        self.page(
            "playlistItems",
            &[
                ("playlistId", id),
                ("maxResults", "50"),
                ("part", part),
                ("fields", fields),
            ],
            cursor,
        )
        .await
    }
    async fn music(
        &self,
        id: &str,
        category: &str,
        cache: &mut HashMap<String, bool>,
    ) -> Res<bool> {
        let mut cursor = String::new();
        let mut seen = HashSet::new();
        loop {
            let page = self.entries(id, &cursor, false).await?;
            let ids: Vec<_> = items(&page)?.iter().filter_map(video_id).collect();
            if ids.iter().any(|id| cache.get(*id) == Some(&true)) {
                return Ok(true);
            }
            let unknown: Vec<_> = ids
                .iter()
                .copied()
                .filter(|id| !cache.contains_key(*id))
                .collect();
            if !unknown.is_empty() {
                let videos = self
                    .page(
                        "videos",
                        &[
                            ("part", "snippet"),
                            ("id", &unknown.join(",")),
                            ("fields", "items(id,snippet/categoryId)"),
                        ],
                        "",
                    )
                    .await?;
                for id in unknown {
                    cache.insert(id.to_owned(), false);
                }
                for video in items(&videos)? {
                    if let Some(id) = video["id"].as_str() {
                        cache.insert(
                            id.to_owned(),
                            video["snippet"]["categoryId"].as_str() == Some(category),
                        );
                    }
                }
                if ids.iter().any(|id| cache.get(*id) == Some(&true)) {
                    return Ok(true);
                }
            }
            let Some(token) = next(&page, &mut seen)? else {
                return Ok(false);
            };
            cursor = token;
        }
    }
    pub async fn playlists(&self) -> Res<Value> {
        let mut rows = vec![];
        let mut cursor = String::new();
        let mut seen = HashSet::new();
        let mut ids = HashSet::new();
        let mut cache = HashMap::new();
        let mut category = String::new();
        let mut skipped = 0;
        let mut channel = String::new();
        loop {
            let page=self.page("playlists",&[("mine","true"),("part","snippet,contentDetails,status"),("maxResults","50"),
       ("fields","nextPageToken,items(id,snippet(title,channelTitle,thumbnails/default/url),contentDetails/itemCount,status/privacyStatus)")],&cursor).await?;
            for item in items(&page)? {
                check_cancel()?;
                let Some(id) = item["id"].as_str().filter(|id| valid_id(id)) else {
                    continue;
                };
                if !ids.insert(id.to_owned()) {
                    continue;
                }
                let snippet = &item["snippet"];
                if channel.is_empty() {
                    channel = snippet["channelTitle"].as_str().unwrap_or("").to_owned()
                }
                let name = snippet["title"].as_str().unwrap_or("Untitled playlist");
                let count = item["contentDetails"]["itemCount"].as_u64();
                let title = title_match(name);
                if !title {
                    if count == Some(0) {
                        continue;
                    }
                    if category.is_empty() {
                        let categories = self
                            .page(
                                "videoCategories",
                                &[
                                    ("part", "snippet"),
                                    ("regionCode", "US"),
                                    ("hl", "en"),
                                    ("fields", "items(id,snippet/title)"),
                                ],
                                "",
                            )
                            .await?;
                        category = items(&categories)?
                            .iter()
                            .find(|v| v["snippet"]["title"] == "Music")
                            .and_then(|v| v["id"].as_str())
                            .ok_or("YouTube did not return the Music category.")?
                            .to_owned();
                    }
                    match self.music(id, &category, &mut cache).await {
                        Ok(true) => (),
                        Ok(false) => continue,
                        Err(e) if e == UNAVAILABLE => {
                            skipped += 1;
                            continue;
                        }
                        Err(e) => return Err(e),
                    }
                }
                let image = snippet["thumbnails"]["default"]["url"]
                    .as_str()
                    .filter(|s| s.starts_with("https://i.ytimg.com/"))
                    .unwrap_or("");
                rows.push(json!({"id":id,"name":name,"count":count,"image":image,"privacy":item["status"]["privacyStatus"],"titleMatch":title}));
            }
            let Some(token) = next(&page, &mut seen)? else {
                break;
            };
            cursor = token;
        }
        Ok(json!({"channel":channel,"playlists":rows,"checked":ids.len(),"skipped":skipped}))
    }
    pub async fn tracks(&self, id: &str) -> Res<Value> {
        let mut cursor = String::new();
        let mut seen = HashSet::new();
        let mut tracks = vec![];
        loop {
            let page = self.entries(id, &cursor, true).await?;
            for item in items(&page)? {
                let Some(video) = video_id(item) else {
                    continue;
                };
                let Some(title) = item["snippet"]["title"].as_str() else {
                    continue;
                };
                if matches!(title, "Deleted video" | "Private video" | "") {
                    continue;
                }
                let artist = item["snippet"]["videoOwnerChannelTitle"]
                    .as_str()
                    .unwrap_or("YouTube");
                tracks.push(json!({"video":video,"title":title,"artist":artist}));
            }
            let Some(token) = next(&page, &mut seen)? else {
                break;
            };
            cursor = token;
        }
        Ok(Value::Array(tracks))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn search_only_returns_valid_videos() {
        let item = json!({"id":{"videoId":"a_b-cdefghi"},"snippet":{"title":"A &amp; B &#39;live&#39;","channelTitle":"Test &lt;artist&gt;"}});
        let page = json!({"nextPageToken":"page2","items":[
            {"id":{"channelId":"12345678901"}},
            {"id":{"videoId":"bad&invalid"},"snippet":{"title":"Wrong"}},
            {"id":{"videoId":"12345678901"},"snippet":{"title":" "}},
            item, item
        ]});
        let result = search_results(&page, "").unwrap();
        assert_eq!(
            result["tracks"],
            json!([{"video":"a_b-cdefghi","title":"A & B 'live'","artist":"Test <artist>"}])
        );
        assert_eq!(result["next"], "page2");
        assert_eq!(search_results(&page, "page2").unwrap()["next"], "");
        assert!(search_results(&json!({}), "").is_err());
        assert_eq!(
            search_results(&json!({"items":[]}), "").unwrap()["tracks"],
            json!([])
        );
    }
    #[test]
    fn names_and_items() {
        assert!(title_match("MY MuSiC"));
        assert!(!title_match("Study"));
        assert!(valid_id("PL_Ab-1"));
        assert!(!valid_id("bad&id=2"));
        assert_eq!(
            video_id(&json!({"contentDetails":{"videoId":"abcdefghijk"}})),
            Some("abcdefghijk")
        );
        let mut seen = HashSet::new();
        let page = json!({"nextPageToken":"a"});
        assert!(next(&page, &mut seen).unwrap().is_some());
        assert!(next(&page, &mut seen).is_err());
    }
}
