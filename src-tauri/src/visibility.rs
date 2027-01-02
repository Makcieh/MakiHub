use std::sync::atomic::{AtomicBool, Ordering};
use tauri::WebviewWindow;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
};
use windows::{
    core::Interface,
    Win32::{
        Foundation::HWND,
        UI::WindowsAndMessaging::{IsIconic, IsWindowVisible},
    },
};

// The host HWND and the embedded WebView have independent visibility.
// Keep scripts, reminders and playback alive even when there's nothing to draw.
fn render(window: &WebviewWindow, visible: bool) {
    let _ = window.with_webview(move |view| unsafe {
        let controller = view.controller();
        let _ = controller.SetIsVisible(visible);
        // Older WebView2 runtimes still support the visibility hint.
        if let Ok(core) = controller
            .CoreWebView2()
            .and_then(|v| v.cast::<ICoreWebView2_19>())
        {
            let _ = core.SetMemoryUsageTargetLevel(if visible {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            });
        }
    });
}

#[tauri::command]
pub fn set_hub_visible(window: WebviewWindow, visible: bool) -> Result<(), String> {
    if visible {
        render(&window, true);
        window.show()
    } else {
        window.hide().map(|()| render(&window, false))
    }
    .map_err(|e| e.to_string())
}

// Windows sends a resize for minimize/restore, including taskbar actions.
// Ignore regular resizes and don't resume a window hidden in the tray.
pub fn watch_minimize(window: &WebviewWindow, handle: isize) {
    let minimized = AtomicBool::new(false);
    let view = window.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Resized(_) = event {
            let hwnd = HWND(handle as _);
            let iconic = unsafe { IsIconic(hwnd).as_bool() };
            if minimized.swap(iconic, Ordering::Relaxed) != iconic {
                render(&view, !iconic && unsafe { IsWindowVisible(hwnd).as_bool() });
            }
        }
    });
}
