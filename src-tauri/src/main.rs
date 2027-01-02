#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod artwork;
mod shell_icon;
mod cloud;
mod corners;
mod launcher;
mod storage;
mod desktop;
mod maintenance;
mod startup;
mod running;
mod youtube;
mod visibility;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};

fn show(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = visibility::set_hub_visible(w.clone(), true);
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
#[tauri::command]
async fn windows_startup(enabled: Option<bool>) -> Result<bool, String> {
    // Run Shell COM calls on their own apartment, outside the WebView thread.
    std::thread::spawn(move || startup::startup(enabled))
        .join()
        .map_err(|_| "Could not access Windows startup settings.")?
}
fn main() {
    let Some(instance) = startup::instance().expect("Could not initialize MakiHub") else {
        return;
    };
    // A shortcut can open today's habits without changing startup preferences.
    let mut context = tauri::generate_context!();
    if std::env::args_os().skip(1).any(|arg| arg == "--habits") {
        if let Some(window) = context
            .config_mut()
            .app
            .windows
            .iter_mut()
            .find(|w| w.label == "main")
        {
            window.url = tauri::WebviewUrl::App("index.html#habits".into());
        }
    }
    tauri::Builder::default()
        .manage(running::Library::default())
        .manage(artwork::Catalog::default())
        .register_asynchronous_uri_scheme_protocol("gameart", artwork::serve)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            if let Some(main) = app.get_webview_window("main") {
                let handle = main.hwnd()?.0 as isize;
                visibility::watch_minimize(&main, handle);
                let corners = corners::WindowCorners::new(handle, main.scale_factor()?);
                main.on_window_event(move |event| match event {
                    tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(true) => {
                        corners.refresh(None)
                    }
                    tauri::WindowEvent::ScaleFactorChanged { scale_factor, .. } => {
                        corners.refresh(Some(*scale_factor))
                    }
                    _ => {}
                });
            }
            let open = MenuItem::with_id(app, "show", "Open MakiHub", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit MakiHub", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("MakiHub")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show(app),
                    "quit" => app.exit(0),
                    _ => (),
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show(tray.app_handle())
                    }
                })
                .build(app)?;
            let handle = app.handle().clone();
            startup::listen(instance, move || show(&handle));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            windows_startup,
            visibility::set_hub_visible,
            desktop::workspace_status, desktop::desktop_alert, desktop::workspace, desktop::music_keys,cloud::page_history,
            launcher::launch_game,
            launcher::pick_launch_file,
            launcher::game_icon,
            running::running_games,
            running::stop_game,
            launcher::scan_windows_apps,
            launcher::scan_installed_games,
            cloud::check_project_status,
            cloud::fetch_cloudflare_projects,
            maintenance::backups, maintenance::recovery, maintenance::update_installer,
            storage::load_data,
            storage::save_data,
            storage::export_backup,
            storage::import_backup,
            storage::pick_cover,
            storage::set_token,
            storage::has_token,
            youtube::youtube_status,
            youtube::youtube_connect,
            youtube::youtube_cancel,
            youtube::youtube_disconnect,
            youtube::youtube_playlists,
            youtube::youtube_search,
            youtube::youtube_tracks
        ])
        .run(context)
        .expect("MakiHub failed to start");
}
