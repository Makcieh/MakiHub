use serde::Deserialize;
use std::{
    os::windows::{ffi::OsStrExt, process::CommandExt},
    path::{Path, PathBuf},
    process::Command,
};
use windows_sys::Win32::{
    Foundation::LocalFree,
    UI::Shell::{CommandLineToArgvW, ShellExecuteW},
};

fn wide(s: &str) -> Vec<u16> {
    std::ffi::OsStr::new(s)
        .encode_wide()
        .chain(Some(0))
        .collect()
}
fn windows() -> PathBuf {
    PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into()))
}
fn open(target: &str) -> Result<(), String> {
    let code = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            wide("open").as_ptr(),
            wide(target).as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        )
    } as isize;
    if code <= 32 {
        Err(format!("Windows could not open this target (code {code}). Check the shortcut or installed launcher."))
    } else {
        Ok(())
    }
}
fn protocol(target: &str) -> bool {
    let lower = target.to_ascii_lowercase();
    [
        "steam://rungameid/",
        "steam://run/",
        "minecraft://",
        "com.epicgames.launcher://apps/",
        "minecraft-launcher://",
        "xbox://",
        "ms-xbox://",
        "goggalaxy://",
        "uplay://",
        "origin2://",
        "battlenet://",
        "roblox://",
        "googleplaygames://launch/?id=",
    ]
    .iter()
    .any(|s| lower.starts_with(s))
        && !target.chars().any(|c| c.is_whitespace() || c == '"')
}
fn arguments(s: &str) -> Result<Vec<String>, String> {
    let mut count = 0;
    // Use the same quoting rules as a Windows executable. Discard the dummy argv[0].
    unsafe {
        let argv = CommandLineToArgvW(wide(&format!("game.exe {s}")).as_ptr(), &mut count);
        if argv.is_null() {
            return Err("Invalid arguments".into());
        }
        let mut result = vec![];
        for i in 1..count {
            let ptr = *argv.add(i as usize);
            let mut len = 0;
            while *ptr.add(len) != 0 {
                len += 1
            }
            result.push(String::from_utf16_lossy(std::slice::from_raw_parts(
                ptr, len,
            )));
        }
        LocalFree(argv.cast());
        Ok(result)
    }
}
#[tauri::command]
pub async fn pick_launch_file(window: tauri::WebviewWindow) -> Result<Option<String>, String> {
    let owner = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
    tauri::async_runtime::spawn_blocking(move || {
        crate::shell_icon::pick(owner).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn game_icon(kind: String, target: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || crate::shell_icon::extract(&kind, target.trim()))
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn launch_game(kind: String, target: String, args: String) -> Result<(), String> {
    let target = target.trim();
    if target.is_empty() || target.chars().chain(args.chars()).any(char::is_control) {
        return Err("Check the launch target and arguments.".into());
    }
    match kind.as_str() {
        "exe" | "lnk" => {
            let path = Path::new(target);
            if !path.is_absolute()
                || !path.is_file()
                || !path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case(&kind))
            {
                return Err(format!("Select an existing .{kind} file."));
            }
            if kind == "lnk" {
                return open(target);
            }
            Command::new(path)
                .current_dir(path.parent().unwrap())
                .args(arguments(&args)?)
                .spawn()
                .map(|_| ())
                .map_err(|e| e.to_string())
        }
        "uri" if protocol(target) => open(target),
        "app" if target.len() <= 256 && !target.contains(['"', '/', ',', ':', '\\']) => {
            Command::new(windows().join("explorer.exe"))
                .arg(format!("shell:AppsFolder\\{target}"))
                .spawn()
                .map(|_| ())
                .map_err(|e| e.to_string())
        }
        _ => Err("Unsupported game URI or Windows App ID. Check the selected launch type.".into()),
    }
}
#[derive(Deserialize, serde::Serialize)]
pub struct StartApp {
    #[serde(rename = "Name")]
    name: String,
    #[serde(rename = "AppID")]
    app_id: String,
}

// Get-StartApps sometimes prefixes an executable with a known folder GUID
// instead of a drive letter. Resolve it on this PC before showing the entry.
fn known_executable(id: &str) -> Option<String> {
    use windows::{
        core::HSTRING,
        Win32::{
            System::Com::{CLSIDFromString, CoTaskMemFree},
            UI::Shell::{SHGetKnownFolderPath, KF_FLAG_DEFAULT},
        },
    };
    let (folder, suffix) = id.split_once('\\')?;
    let relative = Path::new(suffix);
    if folder.len() != 38
        || !folder.starts_with('{')
        || !folder.ends_with('}')
        || suffix.contains([':', '\0'])
        || !relative
            .components()
            .all(|part| matches!(part, std::path::Component::Normal(_)))
        || !relative.extension()?.eq_ignore_ascii_case("exe")
    {
        return None;
    }
    let root = unsafe {
        let guid = CLSIDFromString(&HSTRING::from(folder)).ok()?;
        let path = SHGetKnownFolderPath(&guid, KF_FLAG_DEFAULT, None).ok()?;
        let value = path.to_string();
        CoTaskMemFree(Some(path.0.cast()));
        PathBuf::from(value.ok()?)
    };
    let path = root.join(relative);
    path.is_file().then(|| path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn scan_windows_apps() -> Result<Vec<StartApp>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        const START_APPS: &str = r#"$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); ConvertTo-Json -InputObject @(Get-StartApps | Where-Object { $_.Name -and $_.AppID } | Sort-Object Name) -Compress"#;

        let output = Command::new(windows().join("System32\\WindowsPowerShell\\v1.0\\powershell.exe"))
            .creation_flags(0x08000000)
            .args(["-NoProfile", "-NonInteractive", "-Command", START_APPS])
            .output()
            .map_err(|e| e.to_string())?;
        if !output.status.success() {
            return Err("Could not read the Start menu. Try browsing for a file.".into());
        }
        let mut apps: Vec<StartApp> = serde_json::from_slice(&output.stdout)
            .map_err(|e| format!("Cannot read installed apps: {e}"))?;
        for item in &mut apps {
            if let Some(path) = known_executable(&item.app_id) {
                item.app_id = path;
            }
        }
        Ok(apps)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Deserialize, serde::Serialize)]
pub struct DetectedGame {
    source: String,
    name: String,
    pub(crate) kind: String,
    pub(crate) target: String,
    #[serde(default, skip_serializing)]
    pub(crate) install: String,
    #[serde(default, skip_serializing)]
    pub(crate) executable: String,
    platform: String,
    art: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    icon: String,
}

fn discover_installed() -> Result<(Vec<DetectedGame>, crate::artwork::Index), String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    // Only the bundled script is encoded. No user-controlled data enters PowerShell code.
    let bytes: Vec<u8> = include_str!("discover.ps1")
        .encode_utf16()
        .flat_map(u16::to_le_bytes)
        .collect();
    let output = Command::new(windows().join("System32\\WindowsPowerShell\\v1.0\\powershell.exe"))
        .creation_flags(0x08000000)
        .args(["-NoProfile", "-NonInteractive", "-EncodedCommand"])
        .arg(STANDARD.encode(bytes))
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(
            "Windows couldn't scan the game libraries. Try again or add a game manually.".into(),
        );
    }
    let mut games: Vec<DetectedGame> = serde_json::from_slice(&output.stdout)
        .map_err(|_| "Windows returned an unreadable list of installed games.")?;
    // Send short references to the UI. Only requested images cross into WebView2.
    let scan = getrandom::u64().map_err(|e| e.to_string())?;
    let mut index = crate::artwork::Index::default();
    let mut remaining: u64 = 24 * 1024 * 1024;
    for game in &mut games {
        for (field, max) in [
            (&mut game.icon, 32 * 1024),
            (&mut game.art, 2 * 1024 * 1024),
        ] {
            let file = std::mem::take(field);
            if file.is_empty() {
                continue;
            }
            *field = index
                .register(scan, file, &mut remaining, max)
                .unwrap_or_default();
        }
    }
    Ok((games, index))
}
#[tauri::command]
pub async fn scan_installed_games(
    library: tauri::State<'_, crate::running::Library>,
    catalog: tauri::State<'_, crate::artwork::Catalog>,
) -> Result<Vec<DetectedGame>, String> {
    let (games, index) = tauri::async_runtime::spawn_blocking(discover_installed)
        .await
        .map_err(|e| e.to_string())??;
    library.scanned(&games);
    *catalog.lock().unwrap() = index;
    Ok(games)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resolves_start_menu_executables_only_inside_their_folder() {
        let windows = "{F38BF404-1D43-42F2-9305-67DE0B28FC23}";
        let file = known_executable(&format!(r"{windows}\explorer.exe")).unwrap();
        assert!(Path::new(&file).is_absolute() && Path::new(&file).is_file());
        for tail in [
            r"..\explorer.exe",
            r"\explorer.exe",
            r"C:\explorer.exe",
            "setup.cmd",
        ] {
            assert!(known_executable(&format!(r"{windows}\{tail}")).is_none());
        }
        assert!(known_executable("Sample.Package!App").is_none());
    }
    #[test]
    fn quoted_instance() {
        assert_eq!(
            arguments(r#"--launch "My Vanilla World" --flag"#).unwrap(),
            vec!["--launch", "My Vanilla World", "--flag"]
        );
        assert!(arguments("").unwrap().is_empty())
    }
    #[test]
    fn schemes() {
        assert!(protocol("minecraft://"));
        assert!(protocol("steam://rungameid/123"));
        assert!(!protocol("file:///C:/test.bat"));
        assert!(!protocol("https://test"));
        assert!(!protocol("steam://run/1 foo"))
    }
}
