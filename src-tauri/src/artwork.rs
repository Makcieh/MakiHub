use std::{
    collections::HashMap,
    fs,
    io::Read,
    path::{Component, Path},
    sync::Mutex,
};
use tauri::{http, Manager};

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
const ICO: &[u8] = b"\0\0\x01\0";

fn open_local(path: &str, budget: u64) -> Option<(fs::File, u64)> {
    // Only accept local drive paths from the scanner, never network icon locations.
    let path = Path::new(path);
    if !path.is_absolute()
        || !matches!(path.components().next(),Some(Component::Prefix(prefix)) if matches!(prefix.kind(),std::path::Prefix::Disk(_)))
    {
        return None;
    }
    let max = budget.min(2 * 1024 * 1024);
    let meta = fs::symlink_metadata(path).ok()?;
    if !meta.is_file() || meta.len() > max {
        return None;
    }
    Some((fs::File::open(path).ok()?, meta.len()))
}

pub fn read_local(path: &str, budget: u64) -> Option<Vec<u8>> {
    let (file, size) = open_local(path, budget)?;
    let mut bytes = Vec::with_capacity(size as usize);
    file.take(size + 1).read_to_end(&mut bytes).ok()?;
    (bytes.len() as u64 == size).then_some(bytes)
}

// Only the native scanner can populate this index. WebView requests are opaque
// keys, never filesystem paths. A rescan invalidates the entire previous set.
pub type Catalog = Mutex<Index>;

#[derive(Default)]
pub struct Index {
    files: HashMap<String, (String, u64)>,
}

impl Index {
    pub fn register(
        &mut self,
        scan: u64,
        path: String,
        budget: &mut u64,
        max: u64,
    ) -> Option<String> {
        let (mut file, size) = open_local(&path, max.min(*budget))?;
        // Just the format signature and ICO directory header, not the image.
        let mut header = [0; 22];
        file.read_exact(&mut header).ok()?;
        let (format, _) = image(&header)?;
        let key = format!("/{scan:x}/{}.{format}", self.files.len());
        let url = format!("https://gameart.localhost{key}");
        self.files.insert(key, (path, size));
        *budget -= size;
        Some(url)
    }
}

fn response(entry: Option<(String, u64)>) -> http::Response<Vec<u8>> {
    let builder = http::Response::builder()
        .header(http::header::CACHE_CONTROL, "no-store")
        .header(http::header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    if let Some(mut bytes) = entry.and_then(|(path, size)| read_local(&path, size)) {
        if let Some((format, img)) = image(&bytes) {
            if img.len() != bytes.len() {
                bytes = img.to_vec();
            }
            return builder
                .header(http::header::CONTENT_TYPE, format!("image/{format}"))
                .body(bytes)
                .unwrap();
        }
    }
    builder
        .status(http::StatusCode::NOT_FOUND)
        .body(Vec::new())
        .unwrap()
}

pub fn serve(
    context: tauri::UriSchemeContext<'_, tauri::Wry>,
    request: http::Request<Vec<u8>>,
    responder: tauri::UriSchemeResponder,
) {
    let catalog = context.app_handle().state::<Catalog>();
    let entry = catalog
        .lock()
        .unwrap()
        .files
        .get(request.uri().path())
        .cloned();
    tauri::async_runtime::spawn_blocking(move || responder.respond(response(entry)));
}

// Some launchers wrap a 512px PNG in an ICO directory whose dimensions stop at 256.
// Pass the largest embedded PNG straight to WebView2, avoiding Windows' small icon size.
fn embedded_png(icon: &[u8]) -> Option<&[u8]> {
    let count = u16::from_le_bytes(icon.get(4..6)?.try_into().ok()?) as usize;
    icon.get(6..6 + count * 16)?
        .chunks_exact(16)
        .filter_map(|entry| {
            let len = u32::from_le_bytes(entry[8..12].try_into().ok()?) as usize;
            let start = u32::from_le_bytes(entry[12..16].try_into().ok()?) as usize;
            let payload = icon.get(start..start.checked_add(len)?)?;
            if !payload.starts_with(PNG) || payload.get(12..16)? != b"IHDR" {
                return None;
            }
            let width = u32::from_be_bytes(payload.get(16..20)?.try_into().ok()?);
            let height = u32::from_be_bytes(payload.get(20..24)?.try_into().ok()?);
            Some((width.min(height), payload))
        })
        .max_by_key(|(size, _)| *size)
        .map(|(_, bytes)| bytes)
}

pub fn image(bytes: &[u8]) -> Option<(&'static str, &[u8])> {
    if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Some(("jpeg", bytes))
    } else if bytes.starts_with(PNG) {
        Some(("png", bytes))
    } else if bytes.starts_with(ICO) && bytes.len() >= 22 {
        Some(embedded_png(bytes).map_or(("x-icon", bytes), |png| ("png", png)))
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn serves_only_indexed_images_within_the_scan_budget() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/icons/icon.png");
        let png = include_bytes!("../icons/icon.png");
        let mut budget = png.len() as u64;
        let mut index = Index::default();
        assert!(index.register(1, path.into(), &mut budget, 32).is_none());
        let url = index
            .register(1, path.into(), &mut budget, 32 * 1024)
            .unwrap();
        assert_eq!(budget, 0);
        assert!(index
            .register(1, path.into(), &mut budget, 32 * 1024)
            .is_none());
        let key = url.strip_prefix("https://gameart.localhost").unwrap();
        assert_eq!(key, "/1/0.png");
        let reply = response(index.files.get(key).cloned());
        assert_eq!(reply.headers()[http::header::CONTENT_TYPE], "image/png");
        assert_eq!(reply.body().as_slice(), png);
        for missing in [path, "/2/0.png", "/1/../icons/icon.png"] {
            assert_eq!(response(index.files.get(missing).cloned()).status(), 404);
        }
    }

    #[test]
    fn identifies_formats() {
        assert_eq!(image(&[255, 216, 255]).unwrap().0, "jpeg");
        assert_eq!(image(PNG).unwrap().0, "png");
        assert!(image(b"<html>").is_none());
        assert!(image(ICO).is_none());
    }

    #[test]
    fn largest_png_wins_and_invalid_offsets_are_ignored() {
        let mut ico = vec![0; 6 + 16 * 3];
        ico[..4].copy_from_slice(ICO);
        ico[4] = 3;
        for (i, size) in [32u32, 512, 64].into_iter().enumerate() {
            let start = 6 + i * 16;
            let offset = ico.len() as u32;
            ico[start + 8..start + 12].copy_from_slice(&24u32.to_le_bytes());
            ico[start + 12..start + 16].copy_from_slice(&offset.to_le_bytes());
            ico.extend_from_slice(PNG);
            ico.extend_from_slice(b"\0\0\0\rIHDR");
            ico.extend_from_slice(&size.to_be_bytes());
            ico.extend_from_slice(&size.to_be_bytes());
        }
        let (kind, bytes) = image(&ico).unwrap();
        assert_eq!(kind, "png");
        assert_eq!(&bytes[16..20], &512u32.to_be_bytes());
        ico[34..38].fill(255);
        assert_eq!(&image(&ico).unwrap().1[16..20], &64u32.to_be_bytes());
    }
    #[test]
    fn skips_non_local_paths() {
        assert!(read_local(r"\\example.invalid\share\art.png", 1024).is_none());
        assert!(read_local("relative.ico", 1024).is_none());
    }
}
