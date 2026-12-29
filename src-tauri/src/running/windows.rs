use std::path::PathBuf;
use windows_sys::Win32::{
    Foundation::{CloseHandle, FILETIME, HWND, LPARAM},
    Storage::Packaging::Appx::GetApplicationUserModelId,
    System::Threading::{
        GetProcessTimes, OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    },
    UI::WindowsAndMessaging::{
        EnumWindows, GetWindow, GetWindowLongW, GetWindowTextLengthW, GetWindowThreadProcessId,
        IsWindowVisible, PostMessageW, GWL_EXSTYLE, GW_OWNER, WM_CLOSE, WS_EX_TOOLWINDOW,
    },
};

#[derive(Clone, Debug)]
pub(super) enum Identity {
    Directory(PathBuf),
    Executable(PathBuf),
    App(String),
}
fn normalized(path: &str) -> PathBuf {
    PathBuf::from(path.replace('/', "\\").to_lowercase())
}
pub(super) fn rule(kind: &str, target: &str, install: &str, executable: &str) -> Option<Identity> {
    if kind == "app" && target.contains('!') {
        return Some(Identity::App(target.to_lowercase()));
    }
    let exe = normalized(if kind == "exe" { target } else { executable });
    if exe.is_absolute() && exe.extension().is_some_and(|e| e == "exe") {
        return Some(Identity::Executable(exe));
    }
    let dir = normalized(install);
    if dir.is_absolute()
        && dir.components().count() >= 4
        && !dir
            .components()
            .any(|c| c == std::path::Component::ParentDir)
    {
        return Some(Identity::Directory(dir));
    }
    None
}
#[derive(Debug)]
pub(super) struct Window {
    hwnd: usize,
    pid: u32,
    created: u64,
    pub(super) path: PathBuf,
    app: String,
}
impl Window {
    fn matches(&self, rule: &Identity) -> bool {
        let Some(name) = self.path.file_name().and_then(|n| n.to_str()) else {
            return false;
        };
        if [
            "launcher",
            "crashreport",
            "crashpad",
            "crashhandler",
            "anticheat",
            "helper",
            "updater",
            "unins",
            "redist",
            "setup.exe",
        ]
        .iter()
        .any(|word| name.contains(word))
            || matches!(
                name,
                "steam.exe"
                    | "riotclientservices.exe"
                    | "riotclientux.exe"
                    | "explorer.exe"
                    | "applicationframehost.exe"
                    | "galaxyclient.exe"
                    | "ubisoftconnect.exe"
                    | "battle.net.exe"
                    | "eadesktop.exe"
                    | "makihub.exe"
            )
        {
            return false;
        }
        match rule {
            Identity::Directory(root) => self.path.starts_with(root),
            Identity::Executable(exe) => self.path == *exe,
            Identity::App(id) => self.app == *id,
        }
    }
    pub(super) fn started_at(&self) -> u64 {
        // Windows FILETIME ticks count 100 ns intervals since 1601.
        (self.created / 10_000).saturating_sub(11_644_473_600_000)
    }
    pub(super) fn session(&self) -> String {
        format!("{:x}-{:x}-{:x}", self.pid, self.created, self.hwnd)
    }
}

// Windows calls this callback synchronously on the enumerating thread.
unsafe extern "system" fn collect(hwnd: HWND, param: LPARAM) -> i32 {
    let mut pid = 0;
    if IsWindowVisible(hwnd) == 0
        || !GetWindow(hwnd, GW_OWNER).is_null()
        || GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW != 0
        || GetWindowTextLengthW(hwnd) == 0
        || GetWindowThreadProcessId(hwnd, &mut pid) == 0
        || pid == std::process::id()
    {
        return 1;
    }
    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
    if handle.is_null() {
        return 1;
    }
    let mut path = [0u16; 2048];
    let mut size = path.len() as u32;
    let [mut creation, mut exit, mut kernel, mut user] = [FILETIME::default(); 4];
    let mut id = [0u16; 256];
    let mut count = id.len() as u32;
    let app_ok = GetApplicationUserModelId(handle, &mut count, id.as_mut_ptr()) == 0;
    let valid = QueryFullProcessImageNameW(handle, 0, path.as_mut_ptr(), &mut size) != 0
        && GetProcessTimes(handle, &mut creation, &mut exit, &mut kernel, &mut user) != 0;
    CloseHandle(handle);
    if valid {
        let Ok(path) = String::from_utf16(&path[..size as usize]) else {
            return 1;
        };
        let app = if app_ok && count > 0 {
            String::from_utf16_lossy(&id[..count as usize - 1]).to_lowercase()
        } else {
            String::new()
        };
        let windows = &mut *(param as *mut Vec<Window>);
        windows.push(Window {
            hwnd: hwnd as usize,
            pid,
            created: ((creation.dwHighDateTime as u64) << 32) | creation.dwLowDateTime as u64,
            path: normalized(&path),
            app,
        });
    }
    1
}

pub(super) fn windows() -> Result<Vec<Window>, String> {
    let mut result = Vec::new();
    if unsafe { EnumWindows(Some(collect), &mut result as *mut Vec<Window> as LPARAM) } == 0 {
        return Err("Could not check running games.".into());
    }
    Ok(result)
}
// Display a game even when more than one of its windows is visible.
pub(super) fn playing<'a>(
    windows: &'a [Window],
    identity: &Identity,
) -> Option<(&'a Window, bool)> {
    let mut matches = windows.iter().filter(|window| window.matches(identity));
    let first = matches.next()?;
    let mut multiple = false;
    let oldest = matches.fold(first, |previous, candidate| {
        multiple = true;
        if (candidate.created, candidate.hwnd) < (previous.created, previous.hwnd) {
            candidate
        } else {
            previous
        }
    });
    Some((oldest, multiple))
}
pub(super) fn unique<'a>(windows: &'a [Window], identity: &Identity) -> Option<&'a Window> {
    let (window, multiple) = playing(windows, identity)?;
    (!multiple).then_some(window)
}
pub(super) fn request_close(identity: &Identity, session: &str) -> Result<(), String> {
    // Repeat the lookup after confirmation. A restarted game must never receive a stale request.
    let windows = windows()?;
    let w = unique(&windows, identity)
        .filter(|w| w.session() == session)
        .ok_or("The game window changed or already closed. Check the game and try again.")?;
    let mut pid = 0;
    unsafe {
        let hwnd = w.hwnd as HWND;
        if GetWindowThreadProcessId(hwnd, &mut pid) == 0
            || pid != w.pid
            || PostMessageW(hwnd, WM_CLOSE, 0, 0) == 0
        {
            return Err("Windows could not close the game. Please exit from its own menu.".into());
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "windows/tests.rs"]
mod tests;
