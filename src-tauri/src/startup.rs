//! Manage only plain shortcuts to this executable in the current user's Startup folder.
use std::{
    fs,
    os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle},
    path::{Path, PathBuf},
    sync::Mutex,
};
use windows::{
    core::{Interface, HSTRING},
    Win32::{
        System::Com::*,
        UI::Shell::{
            FOLDERID_Startup, IShellLinkW, SHGetKnownFolderPath, ShellLink, KF_FLAG_DEFAULT,
            SLGP_RAWPATH,
        },
    },
};
use windows_sys::Win32::{
    Foundation::{GetLastError, ERROR_ALREADY_EXISTS, WAIT_OBJECT_0},
    System::Threading::{CreateEventW, SetEvent, WaitForSingleObject, INFINITE},
};

// The first process owns the session-local event. Further launches wake its
// tray window, even when two shortcuts start almost simultaneously.
pub fn instance() -> std::io::Result<Option<OwnedHandle>> {
    let name = if cfg!(debug_assertions) {
        windows_sys::core::w!("Local\\dev.maki.hub.show.debug")
    } else {
        windows_sys::core::w!("Local\\dev.maki.hub.show")
    };
    unsafe {
        let raw = CreateEventW(std::ptr::null(), 0, 0, name);
        if raw.is_null() {
            return Err(std::io::Error::last_os_error());
        }
        let existing = GetLastError() == ERROR_ALREADY_EXISTS;
        let event = OwnedHandle::from_raw_handle(raw);
        if existing {
            if SetEvent(raw) == 0 {
                return Err(std::io::Error::last_os_error());
            }
            return Ok(None);
        }
        Ok(Some(event))
    }
}
pub fn listen(event: OwnedHandle, show: impl Fn() + Send + 'static) {
    std::thread::spawn(move || {
        while unsafe { WaitForSingleObject(event.as_raw_handle(), INFINITE) } == WAIT_OBJECT_0 {
            show();
        }
    });
}

struct Apartment;
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() }
    }
}
fn startup_folder() -> windows::core::Result<PathBuf> {
    unsafe {
        let path = SHGetKnownFolderPath(&FOLDERID_Startup, KF_FLAG_DEFAULT, None)?;
        let result = path.to_string();
        CoTaskMemFree(Some(path.0.cast()));
        Ok(PathBuf::from(result?))
    }
}

fn plain_shortcut(path: &Path, exe: &Path) -> windows::core::Result<bool> {
    unsafe {
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        let file: IPersistFile = link.cast()?;
        file.Load(&HSTRING::from(path), STGM_READ)?;
        let mut buffer = vec![0u16; 32768];
        link.GetPath(&mut buffer, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32)?;
        let len = buffer
            .iter()
            .position(|ch| *ch == 0)
            .unwrap_or(buffer.len());
        if !String::from_utf16_lossy(&buffer[..len]).eq_ignore_ascii_case(&exe.to_string_lossy()) {
            return Ok(false);
        }
        buffer.fill(0);
        link.GetArguments(&mut buffer)?;
        Ok(buffer[0] == 0)
    }
}
fn create_shortcut(path: &Path, exe: &Path) -> windows::core::Result<()> {
    unsafe {
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        link.SetPath(&HSTRING::from(exe))?;
        if let Some(parent) = exe.parent() {
            link.SetWorkingDirectory(&HSTRING::from(parent))?;
        }
        let file: IPersistFile = link.cast()?;
        file.Save(&HSTRING::from(path), true)
    }
}
fn configure(folder: &Path, exe: &Path, enabled: Option<bool>) -> Result<bool, String> {
    let mut matches = Vec::new();
    for entry in fs::read_dir(folder).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("lnk"))
            && entry.file_type().is_ok_and(|t| t.is_file())
            && plain_shortcut(&path, exe).unwrap_or(false)
        {
            matches.push(path);
        }
    }
    match enabled {
        None => Ok(!matches.is_empty()),
        Some(false) => {
            for path in matches {
                fs::remove_file(path).map_err(|e| e.to_string())?;
            }
            Ok(false)
        }
        Some(true) => {
            if matches.is_empty() {
                let path = folder.join("MakiHub.lnk");
                if path.try_exists().map_err(|e| e.to_string())? {
                    return Err(
                        "A different MakiHub shortcut already exists in your Startup folder."
                            .into(),
                    );
                }
                create_shortcut(&path, exe).map_err(|e| e.to_string())?;
            }
            Ok(true)
        }
    }
}

pub fn startup(enabled: Option<bool>) -> Result<bool, String> {
    static LOCK: Mutex<()> = Mutex::new(());
    let _guard = LOCK
        .lock()
        .map_err(|_| "Could not access Startup settings.")?;
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(|e| e.to_string())?;
    }
    let _com = Apartment;
    let folder = startup_folder().map_err(|e| e.to_string())?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    configure(&folder, &exe, enabled)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_in_link_is_idempotent_and_preserves_other_apps() {
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok().unwrap() };
        let _com = Apartment;
        let folder = std::env::temp_dir().join(format!("maki-startup-{}", std::process::id()));
        fs::create_dir(&folder).unwrap();
        let exe = std::env::current_exe().unwrap();
        let link = folder.join("MakiHub.lnk");
        let custom = folder.join("MakiHub - Shortcut.lnk");
        assert!(!configure(&folder, &exe, None).unwrap());
        assert!(configure(&folder, &exe, Some(true)).unwrap());
        fs::rename(&link, &custom).unwrap();
        assert!(configure(&folder, &exe, None).unwrap());
        assert!(configure(&folder, &exe, Some(true)).unwrap());
        assert!(!link.exists());
        create_shortcut(&link, &folder.join("another.exe")).unwrap();
        assert!(!configure(&folder, &exe, Some(false)).unwrap());
        assert!(!custom.exists());
        assert!(link.exists());
        assert!(configure(&folder, &exe, Some(true)).is_err());
        fs::remove_file(link).unwrap();
        fs::remove_dir(folder).unwrap();
    }
}
