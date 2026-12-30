use crate::storage::path;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::Path,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::AppHandle;

static BACKUP: Mutex<()> = Mutex::new(());
fn points(dir: &Path) -> Result<Vec<u64>, String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let mut dates = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name();
        let Some(stamp) = name
            .to_str()
            .and_then(|n| n.strip_suffix(".json"))
            .and_then(|v| v.parse::<u64>().ok())
        else {
            continue;
        };
        if name == std::ffi::OsStr::new(&format!("{stamp}.json"))
            && entry.file_type().is_ok_and(|kind| kind.is_file())
        {
            dates.push(stamp)
        }
    }
    dates.sort_unstable_by(|a, b| b.cmp(a));
    Ok(dates)
}
fn snapshot(dir: &Path, file: &Path, now: u64, days: u64) -> Result<Vec<u64>, String> {
    let dates = points(dir)?;
    if days == 0
        || dates
            .first()
            .is_some_and(|last| *last <= now && now - *last < days * 86400)
        || !file.is_file()
    {
        return Ok(dates);
    }
    let temp = dir.join("snapshot.tmp");
    fs::copy(file, &temp).map_err(|e| e.to_string())?;
    fs::rename(temp, dir.join(format!("{now}.json"))).map_err(|e| e.to_string())?;
    let mut current = points(dir)?;
    for old in current.iter().skip(5) {
        fs::remove_file(dir.join(format!("{old}.json"))).map_err(|e| e.to_string())?;
    }
    current.truncate(5);
    Ok(current)
}
#[tauri::command]
pub async fn backups(app: AppHandle, days: u64) -> Result<Vec<u64>, String> {
    if !matches!(days, 0 | 1 | 7) {
        return Err("Choose daily or weekly backups.".into());
    }
    let _lock = BACKUP.lock().map_err(|_| "Backup unavailable")?;
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs();
    snapshot(
        &path(&app, "recovery")?,
        &path(&app, "library.json")?,
        now,
        days,
    )
}
#[tauri::command]
pub async fn recovery(app: AppHandle, stamp: u64) -> Result<String, String> {
    let dir = path(&app, "recovery")?;
    if !points(&dir)?.contains(&stamp) {
        return Err("Recovery point unavailable.".into());
    }
    fs::read_to_string(dir.join(format!("{stamp}.json"))).map_err(|e| e.to_string())
}

fn version(tag: &str) -> Option<[u32; 3]> {
    let mut values = [0; 3];
    let mut parts = tag.strip_prefix('v').unwrap_or(tag).split('.');
    for n in &mut values {
        let part = parts.next()?;
        *n = part.parse().ok()?;
        if part != n.to_string() {
            return None;
        }
    }
    parts.next().is_none().then_some(values)
}
fn asset(release: &Value, target: &str) -> Result<(String, String), String> {
    let tag = release["tag_name"]
        .as_str()
        .ok_or("Missing GitHub version.")?;
    if tag.strip_prefix('v').unwrap_or(tag) != target
        || version(tag) <= version(env!("CARGO_PKG_VERSION"))
        || release["draft"] != false
        || release["prerelease"] != false
    {
        return Err("Check again for the latest stable release.".into());
    }
    let name = format!("MakiHub_{target}_x64-setup.exe");
    let digest = release["assets"]
        .as_array()
        .and_then(|rows| rows.iter().find(|v| v["name"] == name))
        .and_then(|v| v["digest"].as_str())
        .and_then(|v| v.strip_prefix("sha256:"))
        .filter(|v| v.len() == 64 && v.bytes().all(|c| c.is_ascii_hexdigit()))
        .ok_or("No verified installer found. Check Releases.")?;
    Ok((
        format!("https://github.com/Makcieh/MakiHub/releases/download/{tag}/{name}"),
        digest.to_ascii_lowercase(),
    ))
}

fn hex_digest(hash: Sha256) -> String {
    hash.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

fn verified(file: &Path, digest: &str) -> Result<fs::File, String> {
    use std::os::windows::fs::OpenOptionsExt;
    let mut input = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(file)
        .map_err(|_| "Download the update again.")?;
    let mut hash = Sha256::new();
    let mut buf = [0; 32768];
    loop {
        let n = input.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hash.update(&buf[..n]);
    }
    if hex_digest(hash) != digest {
        return Err("Installer changed. Download it again.".into());
    }
    Ok(input)
}

#[tauri::command]
pub async fn update_installer(app: AppHandle, target: String, install: bool) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .user_agent("MakiHub")
        .https_only(true)
        .timeout(Duration::from_secs(120))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() < 4
                && matches!(
                    attempt.url().host_str(),
                    Some("release-assets.githubusercontent.com" | "objects.githubusercontent.com")
                )
            {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;
    let release = client
        .get("https://api.github.com/repos/Makcieh/MakiHub/releases/latest")
        .send()
        .await
        .map_err(|_| "Cannot reach GitHub.")?
        .error_for_status()
        .map_err(|_| "GitHub release unavailable.")?
        .json::<Value>()
        .await
        .map_err(|_| "Invalid release metadata.")?;
    let (url, digest) = asset(&release, &target)?;
    let file = path(&app, "MakiHub-update.exe")?;
    if !install {
        if verified(&file, &digest).is_ok() {
            return Ok(());
        }
        let mut response = client
            .get(url)
            .send()
            .await
            .map_err(|_| "Could not download the installer.")?;
        if !response.status().is_success() {
            return Err("Installer unavailable.".into());
        }
        let temp = file.with_extension("part");
        let mut out = fs::File::create(&temp).map_err(|e| e.to_string())?;
        let mut total = 0;
        let mut hash = Sha256::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| "Download interrupted.")?
        {
            total += chunk.len();
            if total > 64 * 1024 * 1024 {
                return Err("Installer exceeds 64 MB.".into());
            }
            hash.update(&chunk);
            out.write_all(&chunk).map_err(|e| e.to_string())?;
        }
        drop(out);
        if hex_digest(hash) != digest {
            return Err("Installer verification failed.".into());
        }
        return fs::rename(temp, file).map_err(|e| e.to_string());
    }
    // Keep a handle denying writes and deletion from verification until process creation.
    let _verified = verified(&file, &digest)?;
    std::process::Command::new(file)
        .spawn()
        .map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn snapshots_are_spaced_and_bounded() {
        let dir = std::env::temp_dir().join(format!(
            "makihub-recovery-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&dir).unwrap();
        let source = dir.join("test.txt");
        fs::write(&source, "library").unwrap();
        for i in 1..=7 {
            snapshot(&dir, &source, i * 86400, 1).unwrap();
        }
        let dates = snapshot(&dir, &source, 7 * 86400 + 60, 1).unwrap();
        assert_eq!(dates.len(), 5);
        assert_eq!(dates[4], 3 * 86400);
        for date in dates {
            fs::remove_file(dir.join(format!("{date}.json"))).unwrap();
        }
        fs::remove_file(source).unwrap();
        fs::remove_dir(dir).unwrap();
    }
    #[test]
    fn accepts_only_exact_stable_assets() {
        let mut r = serde_json::json!({"tag_name":"v99.0.0","draft":false,"prerelease":false,"assets":[{"name":"MakiHub_99.0.0_x64-setup.exe","digest":format!("sha256:{}","a".repeat(64))}]});
        assert!(asset(&r, "99.0.0").is_ok());
        assert!(asset(&r, "99.0.1").is_err());
        r["prerelease"] = Value::Bool(true);
        assert!(asset(&r, "99.0.0").is_err());
        r["prerelease"] = Value::Bool(false);
        r["assets"][0]["digest"] = Value::Null;
        assert!(asset(&r, "99.0.0").is_err());
    }
}
