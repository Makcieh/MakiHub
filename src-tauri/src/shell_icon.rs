//! Read the icon resource without running the program or resolving a shortcut through the network.
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{mem::size_of, path::Path};
use windows::{
    core::{w, Interface, HSTRING, PCWSTR},
    Win32::{
        Foundation::{HWND, SIZE},
        Graphics::Gdi::*,
        Storage::FileSystem::GetDriveTypeW,
        System::{Com::*, Environment::ExpandEnvironmentStringsW},
        UI::{
            Shell::{Common::COMDLG_FILTERSPEC, PropertiesSystem::PSGetPropertyKeyFromName, *},
            WindowsAndMessaging::{DestroyIcon, GetIconInfo, HICON, ICONINFO},
        },
    },
};

struct Apartment;
impl Apartment {
    fn enter() -> Option<Self> {
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok().ok()? };
        Some(Self)
    }
}
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() }
    }
}

fn local(path: &str, exts: &[&str]) -> bool {
    let b = path.as_bytes();
    if b.len() < 4
        || !b[0].is_ascii_alphabetic()
        || b[1] != b':'
        || !matches!(b[2], b'\\' | b'/')
        || path[2..].contains([':', '\0'])
        || !Path::new(path)
            .extension()
            .and_then(|s| s.to_str())
            .is_some_and(|ext| exts.iter().any(|e| ext.eq_ignore_ascii_case(e)))
    {
        return false;
    }
    let drive = [b[0] as u16, 58, 92, 0];
    // Removable, fixed, optical, or RAM disk. Exclude mapped network drives.
    matches!(
        unsafe { GetDriveTypeW(PCWSTR(drive.as_ptr())) },
        2 | 3 | 5 | 6
    ) && std::fs::symlink_metadata(path).is_ok_and(|m| m.is_file())
}

fn expanded(buf: &[u16]) -> Option<String> {
    let mut text = vec![0u16; 32768];
    let count =
        unsafe { ExpandEnvironmentStringsW(PCWSTR(buf.as_ptr()), Some(&mut text)) } as usize;
    if count < 2 || count > text.len() {
        return None;
    }
    String::from_utf16(&text[..count - 1])
        .ok()
        .map(|p| p.trim_matches('"').to_owned())
}
fn encode(data: &[u8], format: &str) -> String {
    format!("data:image/{format};base64,{}", STANDARD.encode(data))
}
fn bitmap(h: HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
    let mut bm = BITMAP::default();
    let len = size_of::<BITMAP>() as i32;
    if h.is_invalid()
        || unsafe { GetObjectW(h.into(), len, Some((&mut bm as *mut BITMAP).cast())) } != len
    {
        return None;
    }
    let (width, height) = (bm.bmWidth as u32, bm.bmHeight as u32);
    if !(1..=1024).contains(&width) || !(1..=1024).contains(&height) {
        return None;
    }
    let mut info = BITMAPINFO::default();
    info.bmiHeader = BITMAPINFOHEADER {
        biSize: size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: bm.bmWidth,
        biHeight: -bm.bmHeight,
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        ..Default::default()
    };
    let mut data = vec![0u8; (width * height * 4) as usize];
    unsafe {
        let dc = GetDC(None);
        if dc.is_invalid() {
            return None;
        }
        let lines = GetDIBits(
            dc,
            h,
            0,
            height,
            Some(data.as_mut_ptr().cast()),
            &mut info,
            DIB_RGB_COLORS,
        );
        ReleaseDC(None, dc);
        if lines != height as i32 {
            return None;
        }
    }
    Some((width, height, data))
}
fn png(color: HBITMAP, mask: Option<HBITMAP>, premultiplied: bool) -> Option<String> {
    let (w, h, mut bytes) = bitmap(color)?;
    // Old 24-bit icons use a separate one-bit AND mask.
    let no_alpha = bytes.chunks_exact(4).all(|p| p[3] == 0);
    let alpha = if no_alpha {
        mask.and_then(bitmap)
            .filter(|(mw, mh, _)| *mw == w && *mh == h)
    } else {
        None
    };
    for (i, pixel) in bytes.chunks_exact_mut(4).enumerate() {
        pixel.swap(0, 2);
        if no_alpha {
            pixel[3] = alpha.as_ref().map_or(255, |(_, _, m)| 255 - m[4 * i]);
        }
        let a = pixel[3] as u32;
        if premultiplied && a > 0 && a < 255 {
            for v in &mut pixel[..3] {
                *v = (((*v as u32) * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
    let mut image = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut image, w, h);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.set_compression(png::Compression::Fast);
        let mut out = enc.write_header().ok()?;
        out.write_image_data(&bytes).ok()?;
        out.finish().ok()?;
    }
    Some(encode(&image, "png"))
}

fn resource(path: &str, index: i32) -> Option<String> {
    if !local(path, &["exe", "ico", "dll", "icl", "png"]) {
        return None;
    }
    if path.to_ascii_lowercase().ends_with(".ico") || path.to_ascii_lowercase().ends_with(".png") {
        if let Some(bytes) = crate::artwork::read_local(path, 2 * 1024 * 1024) {
            if let Some(("png", img)) = crate::artwork::image(&bytes) {
                return Some(encode(img, "png"));
            }
        }
    }
    unsafe {
        let mut icon = HICON::default();
        SHDefExtractIconW(&HSTRING::from(path), index, 0, Some(&mut icon), None, 256)
            .ok()
            .ok()?;
        if icon.is_invalid() {
            return None;
        }
        let mut info = ICONINFO::default();
        let ok = GetIconInfo(icon, &mut info);
        let _ = DestroyIcon(icon);
        ok.ok()?;
        let result = png(info.hbmColor, Some(info.hbmMask), false);
        for bitmap in [info.hbmColor, info.hbmMask] {
            if !bitmap.is_invalid() {
                let _ = DeleteObject(bitmap.into());
            }
        }
        result
    }
}
fn shortcut(path: &str) -> Option<String> {
    unsafe {
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
        let file: IPersistFile = link.cast().ok()?;
        file.Load(&HSTRING::from(path), STGM_READ).ok()?;
        let mut name = vec![0u16; 32768];
        let mut index = 0;
        if link.GetIconLocation(&mut name, &mut index).is_ok() {
            if let Some(icon) = expanded(&name).and_then(|file| resource(&file, index)) {
                return Some(icon);
            }
        }
        name.fill(0);
        link.GetPath(&mut name, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32)
            .ok()?;
        let target = expanded(&name)?;
        if !local(&target, &["exe"]) {
            return None;
        }
        resource(&target, 0).or_else(|| shell(&target))
    }
}
fn shell_string(item: &IShellItem2, name: PCWSTR) -> Option<String> {
    unsafe {
        let mut key = Default::default();
        PSGetPropertyKeyFromName(name, &mut key).ok()?;
        let value = item.GetString(&key).ok()?;
        let text = value.to_string();
        CoTaskMemFree(Some(value.0.cast()));
        text.ok()
    }
}

// Packaged apps can supply a transparent taskbar logo alongside their Start
// tile. The shell's default image can bake the tile color and padding into it.
fn unplated_logo(root: &str, logo: &str) -> Option<String> {
    let path = Path::new(logo);
    if logo.contains([':', '\0'])
        || !path
            .components()
            .all(|c| matches!(c, std::path::Component::Normal(_)))
        || !path.extension()?.to_str()?.eq_ignore_ascii_case("png")
    {
        return None;
    }
    let folder = Path::new(root).join(path.parent()?);
    let stem = path.file_stem()?.to_str()?;
    // 96 px covers the 40 px Home pins at up to 240% display scaling.
    for size in [96, 256, 64, 48, 44] {
        for suffix in [
            format!("altform-unplated_targetsize-{size}"),
            format!("targetsize-{size}_altform-unplated"),
        ] {
            let file = folder.join(format!("{stem}.{suffix}.png"));
            let file = file.to_str()?;
            if local(file, &["png"]) {
                if let Some(bytes) = crate::artwork::read_local(file, 512 * 1024) {
                    if let Some(("png", img)) = crate::artwork::image(&bytes) {
                        return Some(encode(img, "png"));
                    }
                }
            }
        }
    }
    None
}

fn package_icon(factory: &IShellItemImageFactory) -> Option<String> {
    let item: IShellItem2 = factory.cast().ok()?;
    let root = shell_string(&item, w!("System.AppUserModel.PackageInstallPath"))?;
    let logo = shell_string(&item, w!("System.Tile.SmallLogoPath"))?;
    unplated_logo(&root, &logo)
}

fn shell(item: &str) -> Option<String> {
    unsafe {
        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(&HSTRING::from(item), None).ok()?;
        if item.starts_with(r"shell:AppsFolder\") && item.contains('!') {
            if let Some(icon) = package_icon(&factory) {
                return Some(icon);
            }
        }
        let image = factory
            .GetImage(SIZE { cx: 256, cy: 256 }, SIIGBF_ICONONLY)
            .ok()?;
        let result = png(image, None, true);
        let _ = DeleteObject(image.into());
        result
    }
}
pub fn extract(kind: &str, target: &str) -> Option<String> {
    let _com = Apartment::enter()?;
    match kind {
        "exe" if local(target, &["exe"]) => resource(target, 0).or_else(|| shell(target)),
        "lnk" if local(target, &["lnk"]) => shortcut(target),
        "app"
            if !target.is_empty()
                && target.len() <= 256
                && !target.contains(['\\', '/', ':', ',', '"', '\0']) =>
        {
            shell(&format!(r"shell:AppsFolder\{target}"))
        }
        _ => None,
    }
}

// File pickers normally follow .lnk files. Preserve the selected shortcut and its arguments.
pub fn pick(owner: isize) -> windows::core::Result<Option<String>> {
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let _com = Apartment;
        let dialog: IFileOpenDialog =
            CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
        dialog.SetOptions(
            dialog.GetOptions()?
                | FOS_NODEREFERENCELINKS
                | FOS_FORCEFILESYSTEM
                | FOS_FILEMUSTEXIST
                | FOS_NOCHANGEDIR,
        )?;
        dialog.SetFileTypes(&[COMDLG_FILTERSPEC {
            pszName: w!("Games and apps (*.exe, *.lnk)"),
            pszSpec: w!("*.exe;*.lnk"),
        }])?;
        dialog.SetTitle(w!("Choose a game or app"))?;
        if let Err(e) = dialog.Show(Some(HWND(owner as *mut _))) {
            if e.code().0 as u32 == 0x800704c7 {
                return Ok(None);
            }
            return Err(e);
        }
        let path = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
        let value = path.to_string();
        CoTaskMemFree(Some(path.0.cast()));
        Ok(Some(value?))
    }
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn selects_an_unplated_logo_and_ignores_tile_and_invalid_paths() {
        let root = std::env::temp_dir().join(format!("maki-logo-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let dir = root.to_str().unwrap();
        let image = include_bytes!("../icons/icon.png");
        let expected = encode(image, "png");
        let tile = root.join("Logo.targetsize-96.png");
        std::fs::write(&tile, image).unwrap();
        assert_eq!(unplated_logo(dir, "Logo.png"), None);
        for file in [
            "Logo.altform-unplated_targetsize-96.png",
            "Logo.targetsize-256_altform-unplated.png",
        ] {
            let path = root.join(file);
            std::fs::write(&path, image).unwrap();
            assert_eq!(unplated_logo(dir, "Logo.png").as_ref(), Some(&expected));
            assert_eq!(unplated_logo(dir, r"images\..\Logo.png"), None);
            assert_eq!(
                unplated_logo(dir, root.join("Logo.png").to_str().unwrap()),
                None
            );
            assert_eq!(unplated_logo(dir, "Logo.exe"), None);
            std::fs::remove_file(path).unwrap();
        }
        std::fs::remove_file(tile).unwrap();
        std::fs::remove_dir(root).unwrap();
    }

    #[test]
    #[ignore = "Requires an installed Store app and its unplated icon path"]
    fn installed_app_uses_its_transparent_logo() {
        let target = std::env::var("MAKIHUB_TEST_APP_ID").unwrap();
        let logo = std::env::var("MAKIHUB_TEST_APP_LOGO").unwrap();
        let expected = encode(&std::fs::read(logo).unwrap(), "png");
        assert!(extract("app", &target).as_ref() == Some(&expected));
    }

    #[test]
    fn rejects_unsafe_targets() {
        for item in [
            r"\\example.invalid\test.exe",
            r"\\?\C:\Apps\test.exe",
            r"relative.exe",
            r"C:\a.exe:stream.exe",
            r"C:\test.txt",
        ] {
            assert!(!local(item, &["exe"]));
        }
    }
}
