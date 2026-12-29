use std::{
    fs,
    io::Read,
    path::{Component, Path},
};

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
const ICO: &[u8] = b"\0\0\x01\0";

pub fn read_local(path: &str, budget: u64) -> Option<Vec<u8>> {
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
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    fs::File::open(path)
        .ok()?
        .take(max + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    (bytes.len() as u64 <= max).then_some(bytes)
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
