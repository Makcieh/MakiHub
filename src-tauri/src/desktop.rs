use std::{collections::BTreeMap, fs, path::PathBuf, process::Command, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;
use windows_sys::Win32::{
    System::Threading::GetCurrentThreadId,
    UI::{Shell::*, WindowsAndMessaging::*},
};

#[link(name = "user32")]
extern "system" {
    fn RegisterHotKey(hwnd: *mut std::ffi::c_void, id: i32, modifiers: u32, key: u32) -> i32;
    fn UnregisterHotKey(hwnd: *mut std::ffi::c_void, id: i32) -> i32;
}
static KEYS: Mutex<Option<(u32, std::thread::JoinHandle<()>)>> = Mutex::new(None);
#[tauri::command]
pub fn music_keys(app: AppHandle, enabled: bool) -> Result<(), String> {
    let mut worker = KEYS.lock().map_err(|_| "Shortcut service unavailable")?;
    if let Some((id, thread)) = worker.take() {
        unsafe {
            if PostThreadMessageW(id, WM_QUIT, 0, 0) != 0 {
                let _ = thread.join();
            }
        }
    }
    if !enabled {
        return Ok(());
    }
    let (send, recv) = std::sync::mpsc::channel();
    let thread = std::thread::spawn(move || unsafe {
        let mut msg: MSG = std::mem::zeroed();
        let null = std::ptr::null_mut();
        PeekMessageW(&mut msg, null, 0, 0, PM_NOREMOVE);
        let mut count = 0;
        // Ctrl + Alt + left, space, right. MOD_NOREPEAT suppresses held keys.
        for key in [0x25, 0x20, 0x27] {
            if RegisterHotKey(null, count + 1, 0x4003, key) == 0 {
                break;
            }
            count += 1;
        }
        if count == 3 && send.send(GetCurrentThreadId()).is_ok() {
            while GetMessageW(&mut msg, null, 0, 0) > 0 {
                if msg.message == WM_HOTKEY {
                    let _ = app.emit("music-key", msg.wParam as i32);
                }
            }
        }
        for key in 1..=count {
            UnregisterHotKey(null, key);
        }
    });
    let id = recv
        .recv()
        .map_err(|_| "A music shortcut is already used by another application.")?;
    *worker = Some((id, thread));
    Ok(())
}

#[tauri::command]
pub fn desktop_alert(app: AppHandle, message: String) -> Result<(), String> {
    let hwnd = app
        .get_webview_window("main")
        .ok_or("Window unavailable")?
        .hwnd()
        .map_err(|e| e.to_string())?
        .0 as isize;
    static NEXT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(881);
    let id = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    unsafe {
        let mut n: NOTIFYICONDATAW = std::mem::zeroed();
        n.cbSize = std::mem::size_of_val(&n) as u32;
        n.hWnd = hwnd as _;
        n.uID = id;
        n.uFlags = NIF_INFO | NIF_ICON;
        n.hIcon = LoadIconW(std::ptr::null_mut(), IDI_INFORMATION);
        n.dwInfoFlags = NIIF_INFO;
        for (out, ch) in n.szInfoTitle.iter_mut().zip("MakiHub".encode_utf16()) {
            *out = ch;
        }
        for (out, ch) in n.szInfo.iter_mut().zip(message.encode_utf16().take(255)) {
            *out = ch;
        }
        if Shell_NotifyIconW(NIM_ADD, &n) == 0 {
            return Err("Windows could not display the reminder.".into());
        }
    }
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(15));
        unsafe {
            let mut n: NOTIFYICONDATAW = std::mem::zeroed();
            n.cbSize = std::mem::size_of_val(&n) as u32;
            n.hWnd = hwnd as _;
            n.uID = id;
            Shell_NotifyIconW(NIM_DELETE, &n);
        }
    });
    Ok(())
}

// Folder permissions stay on this PC. Imported project metadata cannot specify
// an executable, working directory, or shell command.
#[tauri::command]
pub async fn workspace(
    app: AppHandle,
    project: String,
    action: String,
) -> Result<Option<String>, String> {
    use std::os::windows::process::CommandExt;
    let file = crate::storage::path(&app, "workspaces.json")?;
    let mut folders: BTreeMap<String, PathBuf> = if file.exists() {
        serde_json::from_slice(&fs::read(&file).map_err(|e| e.to_string())?)
            .map_err(|_| "Cannot read workspace folders")?
    } else {
        BTreeMap::new()
    };
    if action == "pick" || action == "unlink" {
        if action == "pick" {
            if let Some(folder) = app.dialog().file().blocking_pick_folder() {
                let path = folder.into_path().map_err(|e| e.to_string())?;
                if !path.is_dir()
                    || !matches!(path.components().next(), Some(std::path::Component::Prefix(p)) if matches!(p.kind(),std::path::Prefix::Disk(_)))
                {
                    return Err("Choose a local folder on this PC.".into());
                }
                folders.insert(project.clone(), path);
            }
        } else {
            folders.remove(&project);
        }
        crate::storage::write_atomic(
            file,
            &serde_json::to_vec(&folders).map_err(|e| e.to_string())?,
        )?;
    }
    let Some(dir) = folders.get(&project) else {
        return Ok(None);
    };
    let system = PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows folder unavailable")?);
    let program =
        PathBuf::from(std::env::var_os("ProgramFiles").ok_or("Program Files unavailable")?);
    if action == "git" {
        let git = [program.join("Git/cmd/git.exe"), PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Programs/Git/cmd/git.exe")]
            .into_iter().find(|p| p.is_absolute() && p.is_file()).ok_or("Install Git for Windows to check changes.")?;
        let result = Command::new(git).current_dir(dir)
            .args(["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v1", "--branch", "--ignore-submodules=all", "--untracked-files=normal"])
            .env("GIT_TERMINAL_PROMPT","0").creation_flags(0x08000000).output().map_err(|e|e.to_string())?;
        if !result.status.success() {return Err("Could not read this Git workspace.".into())}
        let text=String::from_utf8_lossy(&result.stdout);
        let mut lines=text.lines();
        let branch=lines.next().unwrap_or("").trim_start_matches("## ");
        let files:Vec<_>=lines.collect();
        let count=files.len();
        let details=files.iter().take(30).copied().collect::<Vec<_>>().join("\n");
        return Ok(Some(format!("{branch} · {count} pending changes\n{details}{}",if count>30{"\n…"}else{""})));
    }
    let mut command = match action.as_str() {
        "folder" => Command::new(system.join("explorer.exe")),
        "code" => {
            let local = PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default())
                .join("Programs/Microsoft VS Code/Code.exe");
            let code = if local.is_file() {
                local
            } else {
                program.join("Microsoft VS Code/Code.exe")
            };
            if !code.is_file() {
                return Err("Install VS Code in its default Windows location.".into());
            }
            Command::new(code)
        }
        "dev" | "start" => {
            if !dir.join("package.json").is_file() {
                return Err("No package.json in this folder.".into());
            }
            let npm = program.join("nodejs/npm.cmd");
            if !npm.is_file() {
                return Err("Install Node.js in Program Files to run npm.".into());
            }
            let mut cmd = Command::new(system.join("System32/cmd.exe"));
            let script = if action == "dev" { "dev" } else { "start" };
            cmd.current_dir(dir).creation_flags(0x10).raw_arg(format!(
                "/d /s /k \"\"{}\" run {}\"",
                npm.display(),
                script
            ));
            cmd.spawn().map_err(|e| e.to_string())?;
            return Ok(Some(dir.display().to_string()));
        }
        "pick" | "unlink" | "read" => return Ok(Some(dir.display().to_string())),
        _ => return Err("Unknown project action".into()),
    };
    command.arg(dir).spawn().map_err(|e| e.to_string())?;
    Ok(Some(dir.display().to_string()))
}

#[tauri::command]
pub async fn workspace_status(
    app: AppHandle,
    project: String,
    port: Option<u16>,
) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    let file = crate::storage::path(&app, "workspaces.json")?;
    let folders: BTreeMap<String, PathBuf> =
        serde_json::from_slice(&fs::read(file).map_err(|e| e.to_string())?)
            .map_err(|_| "Cannot read workspace folders")?;
    let dir = folders
        .get(&project)
        .filter(|d| d.is_dir())
        .ok_or("Link a local project folder first.")?;
    let git = PathBuf::from(std::env::var_os("ProgramFiles").ok_or("Program Files unavailable")?)
        .join("Git/cmd/git.exe");
    let mut result = if !git.is_file() {
        "Git for Windows unavailable".to_string()
    } else if !dir.join(".git").exists() {
        "No local Git repository".to_string()
    } else {
        let output = Command::new(git)
            .current_dir(dir)
            .creation_flags(0x08000000)
            .args([
                "--no-optional-locks",
                "-c",
                "core.fsmonitor=false",
                "status",
                "--porcelain=v1",
                "--branch",
                "--ignore-submodules=all",
            ])
            .output()
            .map_err(|e| e.to_string())?;
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            let mut lines = text.lines();
            let branch = lines.next().unwrap_or_default().trim_start_matches("## ");
            format!("{} · {} pending changes", branch, lines.count())
        } else {
            "Git status unavailable".to_string()
        }
    };
    if let Some(port) = port.filter(|p| *p > 0) {
        let addr = std::net::SocketAddr::from(([127, 0, 0, 1], port));
        let online =
            std::net::TcpStream::connect_timeout(&addr, std::time::Duration::from_millis(800))
                .is_ok();
        result.push_str(&format!(
            " · localhost:{} {}",
            port,
            if online { "listening" } else { "offline" }
        ));
    }
    Ok(result)
}
