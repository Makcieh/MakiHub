use super::*;
use std::{
    process::Command,
    thread::sleep,
    time::{Duration, Instant},
};
fn example(path: &str) -> Window {
    Window {
        hwnd: 4,
        pid: 5,
        created: 6,
        path: normalized(path),
        app: "family!game".into(),
    }
}
#[test]
fn only_specific_games_match() {
    let steam = rule(
        "uri",
        "steam://rungameid/1",
        "D:/Steam/steamapps/common/Game",
        "",
    )
    .unwrap();
    assert!(example(r"d:\steam\SteamApps\common\Game\bin\real.exe").matches(&steam));
    for other in [
        "Game2/real.exe",
        "Game/Launcher.exe",
        "Game/Steam.exe",
        "Game/CrashReporter.exe",
        "Other/real.exe",
    ] {
        assert!(!example(&format!("D:/Steam/steamapps/common/{other}")).matches(&steam));
    }
    assert!(rule("uri", "steam://run/1", "D:/", "").is_none());
    assert!(rule("uri", "steam://run/1", "D:/Games/../Games", "").is_none());
    assert!(rule("uri", "googleplaygames://launch/?id=test", "", "").is_none());
    let app = rule("app", "Family!Game", "", "").unwrap();
    assert!(example("D:/Games/Real.exe").matches(&app));
    let exe = rule("exe", "D:/Games/Real.exe", "", "").unwrap();
    assert!(!example("E:/Games/Real.exe").matches(&exe));
    let one = example("D:/Games/Real.exe");
    let mut two = example("D:/Games/Real.exe");
    two.created += 1;
    assert_ne!(one.session(), two.session());
    let all = [two, one];
    let (active, multiple) = playing(&all, &exe).unwrap();
    assert!(multiple);
    assert_eq!(active.created, 6);
    assert!(unique(&all, &exe).is_none());
    let mut single = example("D:/Games/Real.exe");
    single.created = 116_444_736_000_000_000 + 1_700_000_000_000 * 10_000;
    assert_eq!(single.started_at(), 1_700_000_000_000);
}

#[test]
#[ignore = "Spawns a temporary native window on a Windows desktop"]
fn close_disposable_window() {
    let exe = std::env::current_exe().unwrap();
    let mut child = Command::new(&exe)
        .args(["--ignored", "window_fixture", "--nocapture"])
        .spawn()
        .unwrap();
    let identity = Identity::Executable(normalized(exe.to_str().unwrap()));
    let start = Instant::now();
    let session = loop {
        let candidates = windows().unwrap();
        if let Some(found) = unique(&candidates, &identity) {
            assert_eq!(found.pid, child.id());
            break found.session();
        }
        assert!(
            start.elapsed() < Duration::from_secs(10),
            "No test window detected"
        );
        sleep(Duration::from_millis(100));
    };
    assert!(request_close(&identity, "old-session").is_err());
    request_close(&identity, &session).unwrap();
    assert!(child.wait().unwrap().success());
    assert!(request_close(&identity, &session).is_err());
}

#[test]
#[ignore = "Temporary window for close_disposable_window"]
fn window_fixture() {
    use std::ptr::null_mut;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    let class: Vec<_> = "STATIC\0".encode_utf16().collect();
    let title: Vec<_> = "MakiHub test window\0".encode_utf16().collect();
    unsafe {
        let hwnd = CreateWindowExW(
            WS_EX_NOACTIVATE,
            class.as_ptr(),
            title.as_ptr(),
            WS_POPUP | WS_VISIBLE,
            -16000,
            -16000,
            16,
            16,
            null_mut(),
            null_mut(),
            null_mut(),
            null_mut(),
        );
        assert!(!hwnd.is_null());
        let mut msg = MSG::default();
        let start = Instant::now();
        while start.elapsed() < Duration::from_secs(14) {
            if PeekMessageW(&mut msg, hwnd, 0, 0, PM_REMOVE) != 0 {
                DispatchMessageW(&msg);
                if msg.message == WM_CLOSE {
                    assert_eq!(IsWindow(hwnd), 0);
                    return;
                }
            }
            sleep(Duration::from_millis(15));
        }
        DestroyWindow(hwnd);
        panic!("Close request never arrived");
    }
}
