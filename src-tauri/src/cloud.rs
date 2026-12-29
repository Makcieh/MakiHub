use reqwest::{redirect::Policy, Client};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use tauri::AppHandle;
type Res<T> = Result<T, String>;
fn web_url(raw: &str) -> Res<url::Url> {
    let url = url::Url::parse(raw).map_err(|_| "Invalid URL")?;
    if !matches!(url.scheme(), "http" | "https")
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("Use an HTTP or HTTPS address without credentials.".into());
    }
    Ok(url)
}
#[tauri::command]
pub async fn check_project_status(url: String) -> Res<Value> {
    let url = web_url(&url)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(Policy::limited(5))
        .build()
        .map_err(|e| e.to_string())?;
    let start = Instant::now();
    let response = client.get(url).send().await;
    let latency = start.elapsed().as_millis();
    let Ok(mut response) = response else {
        return Ok(json!({"online":false, "latency":latency}));
    };
    let code = response.status();
    let page = response.url().clone();
    // Reuse the existing health request. Read only a bounded prefix of HTML pages.
    let html = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.to_ascii_lowercase().starts_with("text/html"));
    let mut head = Vec::new();
    if html && code.is_success() {
        const LIMIT: usize = 96 * 1024;
        while let Ok(Some(chunk)) = response.chunk().await {
            let start = head.len().saturating_sub(6);
            head.extend_from_slice(&chunk[..chunk.len().min(LIMIT - head.len())]);
            if let Some(end) = head[start..]
                .windows(7)
                .position(|w| w.eq_ignore_ascii_case(b"</head>"))
            {
                head.truncate(start + end);
                break;
            }
            if head.len() == LIMIT {
                break;
            }
        }
    }
    Ok(json!({
        "online":code.is_success(), "latency":latency, "code":code.as_u16(),
        "page":page.as_str(), "head":String::from_utf8_lossy(&head)
    }))
}
async fn request(client: &Client, account: &str, token: &str, route: &str) -> Res<Value> {
    let res = client
        .get(format!(
            "https://api.cloudflare.com/client/v4/accounts/{account}/{route}"
        ))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|_| "Cannot reach Cloudflare. Check your connection.")?;
    if !res.status().is_success() {
        return Err(format!(
            "Cloudflare returned {} for {}. Check the account and read permissions.",
            res.status(),
            route.split('?').next().unwrap()
        ));
    }
    let data = res
        .json::<Value>()
        .await
        .map_err(|_| "Invalid Cloudflare response")?;
    if data["success"] != true {
        return Err("Cloudflare rejected the request.".into());
    }
    Ok(data)
}
async fn list(client: &Client, account: &str, token: &str, path: &str) -> Res<Vec<Value>> {
    let mut results = vec![];
    for page in 1..=1000 {
        let data = request(
            client,
            account,
            token,
            &format!("{path}?page={page}&per_page=25"),
        )
        .await?;
        let rows = data["result"]
            .as_array()
            .ok_or("Unexpected Cloudflare project list")?;
        results.extend(rows.iter().cloned());
        let info = &data["result_info"];
        if rows.is_empty()
            || page
                >= info["total_pages"]
                    .as_u64()
                    .unwrap_or_else(|| info["total_count"].as_u64().unwrap_or(0).div_ceil(25))
        {
            break;
        }
    }
    Ok(results)
}
#[tauri::command]
pub async fn fetch_cloudflare_projects(app: AppHandle, account: String) -> Res<Value> {
    if account.len() != 32 || !account.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Enter a 32-character Cloudflare account ID.".into());
    }
    let token = crate::storage::token(&app)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(Policy::none())
        .build()
        .map_err(|e| e.to_string())?;
    let mut rows = vec![];
    let mut warnings = vec![];
    match list(&client, &account, &token, "pages/projects").await {
        Ok(pages) => {
            for p in pages {
                let Some(name) = p["name"].as_str() else {
                    continue;
                };
                let domain = p["subdomain"]
                    .as_str()
                    .or_else(|| p["domains"][0].as_str())
                    .map(String::from)
                    .unwrap_or_else(|| format!("{name}.pages.dev"));
                let stage = &p["latest_deployment"];
                let status = stage["latest_stage"]["status"]
                    .as_str()
                    .unwrap_or("No deployment");
                let date = stage["created_on"]
                    .as_str()
                    .unwrap_or("")
                    .split('T')
                    .next()
                    .unwrap();
                rows.push(json!({"name":name,"url":format!("https://{domain}"),"deployment":format!("Pages · {status} {date}"),"sourceId":format!("{account}/pages/{name}")}));
            }
        }
        Err(e) => warnings.push(e),
    }
    match list(&client, &account, &token, "workers/scripts").await {
        Ok(scripts) if !scripts.is_empty() => {
            match request(&client, &account, &token, "workers/subdomain").await {
                Ok(data) => {
                    if let Some(domain) = data["result"]["subdomain"]
                        .as_str()
                        .filter(|s| !s.is_empty())
                    {
                        for p in scripts {
                            let Some(name) = p["id"].as_str() else {
                                continue;
                            };
                            let date = p["modified_on"]
                                .as_str()
                                .unwrap_or("")
                                .split('T')
                                .next()
                                .unwrap();
                            rows.push(json!({"name":name,"url":format!("https://{name}.{domain}.workers.dev"),"deployment":format!("Worker · Updated {date}"),"sourceId":format!("{account}/worker/{name}")}));
                        }
                    } else {
                        warnings.push(
                            "Set up a workers.dev subdomain or add custom routes manually.".into(),
                        )
                    }
                }
                Err(e) => warnings.push(e),
            }
        }
        Ok(_) => (),
        Err(e) => warnings.push(e),
    }
    Ok(json!({"projects":rows,"warnings":warnings}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn web_only() {
        assert!(web_url("https://example.com").is_ok());
        assert!(web_url("file:///C:/").is_err());
        assert!(web_url("https://me:password@example.com").is_err())
    }
}

#[tauri::command]
pub async fn page_history(app: AppHandle, source: String) -> Res<Vec<Value>> {
    let parts = source.split('/').collect::<Vec<_>>();
    let [account, "pages", name] = parts.as_slice() else {
        return Err("Select a synced Pages project.".into());
    };
    if account.len() != 32
        || !account.bytes().all(|c| c.is_ascii_hexdigit())
        || name.is_empty()
        || !name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
    {
        return Err("Invalid Pages project.".into());
    }
    let token = crate::storage::token(&app)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(15))
        .redirect(Policy::none())
        .build()
        .map_err(|e| e.to_string())?;
    let d = request(
        &client,
        account,
        &token,
        &format!("pages/projects/{name}/deployments?per_page=10"),
    )
    .await?;
    Ok(d["result"].as_array().into_iter().flatten().map(|r|json!({"title":r["environment"],"url":r["url"],"date":r["created_on"],"state":r["latest_stage"]["status"]})).collect())
}
