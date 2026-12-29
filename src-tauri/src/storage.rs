use base64::{engine::general_purpose::STANDARD, Engine};
use std::{fs, io::Write, path::PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
};
type Res<T> = Result<T, String>;
pub(crate) fn path(app: &AppHandle, name: &str) -> Res<PathBuf> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}
pub(crate) fn write_atomic(file: PathBuf, bytes: &[u8]) -> Res<()> {
    let temp = file.with_extension("tmp");
    let mut f = fs::File::create(&temp).map_err(|e| e.to_string())?;
    f.write_all(bytes)
        .and_then(|_| f.sync_all())
        .map_err(|e| e.to_string())?;
    drop(f);
    fs::rename(temp, file).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn load_data(app: AppHandle) -> Res<Option<String>> {
    let file = path(&app, "library.json")?;
    if !file.try_exists().map_err(|e| e.to_string())? {
        return Ok(None);
    }
    let data = fs::read_to_string(file).map_err(|e| e.to_string())?;
    app.state::<crate::running::Library>().saved(&data);
    Ok(Some(data))
}
#[tauri::command]
pub async fn save_data(app: AppHandle, data: String) -> Res<()> {
    write_atomic(path(&app, "library.json")?, data.as_bytes())?;
    app.state::<crate::running::Library>().saved(&data);
    Ok(())
}
pub(crate) fn crypt(input: &[u8], encrypt: bool) -> Res<Vec<u8>> {
    use std::ptr::{null, null_mut};
    let blob = CRYPT_INTEGER_BLOB {
        cbData: input.len() as u32,
        pbData: input.as_ptr().cast_mut(),
    };
    let mut out = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: null_mut(),
    };
    unsafe {
        let ok = if encrypt {
            CryptProtectData(
                &blob,
                null(),
                null(),
                null_mut(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &blob,
                null_mut(),
                null(),
                null_mut(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 {
            return Err("Windows could not access the saved token. Save it again.".into());
        }
        let bytes = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(out.pbData.cast());
        Ok(bytes)
    }
}
#[tauri::command]
pub fn has_token(app: AppHandle) -> Res<bool> {
    Ok(path(&app, "cloudflare.bin")?.is_file())
}
#[tauri::command]
pub fn set_token(app: AppHandle, token: String) -> Res<()> {
    let file = path(&app, "cloudflare.bin")?;
    if token.trim().is_empty() {
        if file.exists() {
            fs::remove_file(file).map_err(|e| e.to_string())?
        }
        return Ok(());
    }
    write_atomic(file, &crypt(token.trim().as_bytes(), true)?)
}
pub fn token(app: &AppHandle) -> Res<String> {
    let bytes = fs::read(path(app, "cloudflare.bin")?)
        .map_err(|_| "Save your API token in Settings first.")?;
    String::from_utf8(crypt(&bytes, false)?).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn pick_cover(app: AppHandle) -> Res<Option<String>> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Cover image", &["jpg", "jpeg", "png", "webp", "gif"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|e| e.to_string())?;
    let mime = match path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "jpg" | "jpeg" => "jpeg",
        "png" => "png",
        "webp" => "webp",
        "gif" => "gif",
        _ => return Err("Select a JPG, PNG, WebP or GIF.".into()),
    };
    if path.metadata().map_err(|e| e.to_string())?.len() > 5 * 1024 * 1024 {
        return Err("Choose a cover smaller than 5 MB.".into());
    }
    Ok(Some(format!(
        "data:image/{mime};base64,{}",
        STANDARD.encode(fs::read(path).map_err(|e| e.to_string())?)
    )))
}
#[tauri::command]
pub async fn export_backup(app: AppHandle, data: String, shared: Option<bool>) -> Res<bool> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("JSON", &["json"])
        .set_file_name(if shared.unwrap_or(false) {
            "MakiHub-shared.json"
        } else {
            "MakiHub-backup.json"
        })
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let path = file.into_path().map_err(|e| e.to_string())?;
    if !path
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case("json"))
    {
        return Err("Select a .json file.".into());
    }
    fs::write(path, data).map_err(|e| e.to_string())?;
    Ok(true)
}
#[tauri::command]
pub async fn import_backup(app: AppHandle) -> Res<Option<String>> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("JSON", &["json"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    fs::read_to_string(file.into_path().map_err(|e| e.to_string())?)
        .map(Some)
        .map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dpapi_roundtrip() {
        let data = b"dummy-token";
        let saved = crypt(data, true).unwrap();
        assert_ne!(saved, data);
        assert_eq!(crypt(&saved, false).unwrap(), data)
    }
}
