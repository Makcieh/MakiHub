//! Desktop OAuth stays in the native process. Only YouTube metadata goes to the UI.
use crate::storage::{crypt, path, write_atomic};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use reqwest::{redirect::Policy, Client};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;
mod catalog;
type Res<T> = Result<T, String>;
const SCOPE: &str = "https://www.googleapis.com/auth/youtube.readonly";
const TOKEN: &str = "https://oauth2.googleapis.com/token";
const FILE: &str = "youtube.bin";
static BUSY: AtomicBool = AtomicBool::new(false);
static CANCEL: AtomicBool = AtomicBool::new(false);

struct Operation;
impl Operation {
    fn start() -> Res<Self> {
        if BUSY.swap(true, Ordering::SeqCst) {
            return Err("A YouTube operation is already in progress.".into());
        }
        CANCEL.store(false, Ordering::SeqCst);
        Ok(Self)
    }
}
impl Drop for Operation {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst)
    }
}
fn check_cancel() -> Res<()> {
    if CANCEL.load(Ordering::SeqCst) {
        Err("Canceled.".into())
    } else {
        Ok(())
    }
}
#[tauri::command]
pub fn youtube_cancel() {
    CANCEL.store(true, Ordering::SeqCst)
}

#[derive(Serialize, Deserialize)]
struct Credentials {
    client_id: String,
    #[serde(default)]
    client_secret: String,
    #[serde(default)]
    refresh: String,
}
#[derive(Deserialize)]
struct DesktopFile {
    installed: Credentials,
}
fn parse_client(bytes: &[u8]) -> Res<Credentials> {
    let DesktopFile { mut installed } = serde_json::from_slice(bytes).map_err(|_| {
        "Choose the Desktop app JSON downloaded from Google Auth Platform → Clients."
    })?;
    if !installed.client_id.ends_with(".apps.googleusercontent.com")
        || installed.client_id.len() > 300
        || !installed
            .client_id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b".-".contains(&c))
    {
        return Err("This file does not contain a Google Desktop client ID.".into());
    }
    installed.refresh.clear();
    Ok(installed)
}
fn pick(app: &AppHandle) -> Res<Credentials> {
    let mut picker = app.dialog().file();
    if let Ok(folder) = app.path().download_dir() {
        picker = picker.set_directory(folder);
    }
    let file = picker
        .add_filter("Google Desktop OAuth", &["json"])
        .blocking_pick_file()
        .ok_or("Canceled.")?;
    let file = file.into_path().map_err(|_| "Select a local JSON file.")?;
    if file
        .metadata()
        .map_err(|_| "Cannot read the Google client file.")?
        .len()
        > 65536
    {
        return Err("Choose a small Desktop client JSON file.".into());
    }
    parse_client(&fs::read(file).map_err(|_| "Cannot read the Google client file.")?)
}
fn save(app: &AppHandle, c: &Credentials) -> Res<()> {
    let data = serde_json::to_vec(c).map_err(|_| "Unable to save the YouTube connection.")?;
    write_atomic(path(app, FILE)?, &crypt(&data, true)?)
}
fn load(app: &AppHandle) -> Res<Credentials> {
    let data = fs::read(path(app, FILE)?).map_err(|_| "Connect YouTube first.")?;
    serde_json::from_slice(&crypt(&data, false)?)
        .map_err(|_| "Select the Google client JSON again.".into())
}
#[tauri::command]
pub fn youtube_status(app: AppHandle) -> Res<&'static str> {
    if !path(&app, FILE)?.exists() {
        return Ok("new");
    }
    let c = load(&app)?;
    Ok(if c.refresh.is_empty() {
        "ready"
    } else {
        "connected"
    })
}
fn random() -> Res<String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|_| "Windows could not start a secure sign-in.")?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}
fn http() -> Res<Client> {
    Client::builder()
        .https_only(true)
        .redirect(Policy::none())
        .timeout(Duration::from_secs(25))
        .build()
        .map_err(|_| "Cannot initialize Google connection.".into())
}
fn callback(request: &str, expected: &str) -> Option<Res<String>> {
    let path = request.strip_prefix("GET ")?.split_whitespace().next()?;
    if !path.starts_with("/?") {
        return None;
    }
    let url = Url::parse(&format!("http://127.0.0.1{path}")).ok()?;
    let field = |key: &str| {
        url.query_pairs()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.into_owned())
    };
    if field("state")? != expected {
        return None;
    }
    if field("error").is_some() {
        return Some(Err(
            "Google sign-in was declined. Check your test user and try again.".into(),
        ));
    }
    Some(
        field("code")
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "Google did not return an authorization code.".into()),
    )
}
fn wait_for_google(listener: TcpListener, state: String) -> Res<String> {
    use std::io::Read;
    listener
        .set_nonblocking(true)
        .map_err(|_| "Cannot receive the Google response.")?;
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(300) {
        check_cancel()?;
        let mut socket = match listener.accept() {
            Ok((s, _)) => s,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
            Err(_) => return Err("Could not receive Google sign-in.".into()),
        };
        // A Windows socket can inherit the listener's nonblocking mode.
        // Wait for the browser to send its first line, even on a preconnected socket.
        if socket.set_nonblocking(false).is_err() {
            continue;
        }
        let _ = socket.set_read_timeout(Some(Duration::from_secs(2)));
        let _ = socket.set_write_timeout(Some(Duration::from_secs(2)));
        let mut request = String::new();
        if BufReader::new((&socket).take(16384))
            .read_line(&mut request)
            .is_err()
        {
            continue;
        }
        let Some(result) = callback(&request, &state) else {
            let _ = socket.write_all(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
            continue;
        };
        let msg = if result.is_ok() {
            "Google replied. Return to MakiHub to check your connection."
        } else {
            "Sign-in canceled. Return to MakiHub."
        };
        let _=write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\n\r\n<!doctype html><title>MakiHub</title><h2>MakiHub</h2><p>{msg}</p>");
        return result;
    }
    Err("Google sign-in timed out. Please try again.".into())
}
async fn exchange(
    client: &Client,
    c: &mut Credentials,
    mut form: Vec<(&str, &str)>,
) -> Res<String> {
    // Copy into owned fields so neither the code nor the token appears in a URL or error.
    let mut body: Vec<(String, String)> = form
        .drain(..)
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect();
    body.push(("client_id".into(), c.client_id.clone()));
    if !c.client_secret.is_empty() {
        body.push(("client_secret".into(), c.client_secret.clone()));
    }
    let response = client
        .post(TOKEN)
        .form(&body)
        .send()
        .await
        .map_err(|_| "Cannot reach Google. Check your connection.")?;
    let data = response
        .json::<Value>()
        .await
        .map_err(|_| "Invalid Google response.")?;
    match data["error"].as_str() {
        Some("invalid_client") => {
            return Err("Google rejected the client. Choose the correct Desktop app JSON.".into())
        }
        Some("invalid_grant") => {
            return Err("YouTube access expired or was revoked. Sign in again.".into())
        }
        Some(_) => {
            return Err(
                "Google could not authorize MakiHub. Check the project and your test user.".into(),
            )
        }
        None => (),
    }
    if let Some(scope) = data["scope"].as_str() {
        if !scope.split_whitespace().any(|s| s == SCOPE) {
            return Err("Allow read-only YouTube access to list playlists.".into());
        }
    }
    if let Some(refresh) = data["refresh_token"].as_str() {
        c.refresh = refresh.into();
    }
    data["access_token"]
        .as_str()
        .map(str::to_owned)
        .ok_or_else(|| "No Google access token was returned.".into())
}
#[tauri::command]
pub async fn youtube_connect(app: AppHandle, replace: bool) -> Res<()> {
    let _operation = Operation::start()?;
    let mut c = if replace || !path(&app, FILE)?.exists() {
        let handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || pick(&handle))
            .await
            .map_err(|_| "Unable to choose a client.")??
    } else {
        load(&app)?
    };
    if !path(&app, FILE)?.exists() || load(&app).is_ok_and(|old| old.refresh.is_empty()) {
        save(&app, &c)?
    }
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|_| "Unable to start Google sign-in locally.")?;
    let redirect = format!(
        "http://127.0.0.1:{}/",
        listener
            .local_addr()
            .map_err(|_| "Local sign-in failed.")?
            .port()
    );
    let state = random()?;
    let verifier = random()?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let mut url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap();
    url.query_pairs_mut().extend_pairs([
        ("client_id", c.client_id.as_str()),
        ("redirect_uri", &redirect),
        ("response_type", "code"),
        ("scope", SCOPE),
        ("access_type", "offline"),
        ("prompt", "select_account consent"),
        ("state", &state),
        ("code_challenge", &challenge),
        ("code_challenge_method", "S256"),
    ]);
    check_cancel()?;
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|_| "Cannot open your browser for Google sign-in.")?;
    let code = tauri::async_runtime::spawn_blocking(move || wait_for_google(listener, state))
        .await
        .map_err(|_| "Google sign-in stopped.")??;
    check_cancel()?;
    c.refresh.clear();
    exchange(
        &http()?,
        &mut c,
        vec![
            ("grant_type", "authorization_code"),
            ("code", &code),
            ("redirect_uri", &redirect),
            ("code_verifier", &verifier),
        ],
    )
    .await?;
    if c.refresh.is_empty() {
        return Err("Google did not grant offline access. Sign in again.".into());
    }
    save(&app, &c)
}
#[tauri::command]
pub async fn youtube_disconnect(app: AppHandle) -> Res<bool> {
    let _operation = Operation::start()?;
    let file = path(&app, FILE)?;
    let previous = load(&app).ok();
    if file.exists() {
        fs::remove_file(file).map_err(|_| "Could not remove the local YouTube connection.")?
    }
    let Some(c) = previous else { return Ok(false) };
    if c.refresh.is_empty() {
        return Ok(true);
    }
    Ok(http()?
        .post("https://oauth2.googleapis.com/revoke")
        .form(&[("token", c.refresh)])
        .send()
        .await
        .is_ok_and(|r| r.status().is_success()))
}
async fn authorized(app: &AppHandle) -> Res<catalog::Api> {
    let client = http()?;
    let mut c = load(app)?;
    if c.refresh.is_empty() {
        return Err("Sign in with Google first.".into());
    }
    let refresh = c.refresh.clone();
    let token = exchange(
        &client,
        &mut c,
        vec![("grant_type", "refresh_token"), ("refresh_token", &refresh)],
    )
    .await?;
    if refresh != c.refresh {
        save(app, &c)?
    }
    Ok(catalog::Api { client, token })
}
#[tauri::command]
pub async fn youtube_playlists(app: AppHandle) -> Res<Value> {
    let _operation = Operation::start()?;
    authorized(&app).await?.playlists().await
}
#[tauri::command]
pub async fn youtube_search(app: AppHandle, query: String, cursor: String) -> Res<Value> {
    let query = query.trim();
    if query.is_empty() || query.chars().count() > 200 || cursor.len() > 1024 {
        return Err("Enter a song or artist using up to 200 characters.".into());
    }
    let _operation = Operation::start()?;
    authorized(&app).await?.search(query, &cursor).await
}
#[tauri::command]
pub async fn youtube_tracks(app: AppHandle, list: String) -> Res<Value> {
    let _operation = Operation::start()?;
    if !catalog::valid_id(&list) {
        return Err("Invalid playlist ID.".into());
    }
    authorized(&app).await?.tracks(&list).await
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn delayed_browser_request() {
        use std::net::TcpStream;
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let worker = std::thread::spawn(move || wait_for_google(listener, "expected".into()));
        let mut browser = TcpStream::connect(address).unwrap();
        std::thread::sleep(Duration::from_millis(225));
        browser
            .write_all(b"GET /?state=expected&code=local_test HTTP/1.1\r\nHost: localhost\r\n\r\n")
            .unwrap();
        assert_eq!(worker.join().unwrap().unwrap(), "local_test");
    }
    #[test]
    fn validate_callback() {
        assert!(callback("GET /?code=abc&state=bad HTTP/1.1", "ok").is_none());
        assert!(callback("GET /?code=abc&state=ok HTTP/1.1", "ok")
            .unwrap()
            .is_ok());
        assert!(
            callback("GET /?error=access_denied&state=ok HTTP/1.1", "ok")
                .unwrap()
                .is_err()
        );
        assert!(callback("GET /favicon.ico HTTP/1.1", "ok").is_none());
    }
    #[test]
    fn only_desktop_clients() {
        assert!(
            parse_client(br#"{"web":{"client_id":"abc.apps.googleusercontent.com"}}"#).is_err()
        );
        assert!(parse_client(
            br#"{"installed":{"client_id":"abc.apps.googleusercontent.com","refresh":"ignored"}}"#
        )
        .unwrap()
        .refresh
        .is_empty());
    }
}
