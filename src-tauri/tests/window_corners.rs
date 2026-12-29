#[path = "../src/corners.rs"]
mod corners;
use corners::WindowCorners;
use windows::{
    core::w,
    Win32::{
        Graphics::Gdi::{CreateRectRgn, DeleteObject, GetWindowRgn, PtInRegion},
        UI::WindowsAndMessaging::*,
    },
};

#[test]
fn window_region_tracks_size_scale_and_window_state() {
    unsafe {
        // Exercise the real Win32 region on a hidden, borderless test window.
        let hwnd = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            w!("STATIC"),
            w!(""),
            WS_POPUP,
            0,
            0,
            1240,
            820,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let corners = WindowCorners::new(hwnd.0 as isize, 1.0);
        let region = CreateRectRgn(0, 0, 0, 0);
        let contains = |x, y| PtInRegion(region, x, y).as_bool();
        let check_bounds = |width, height| {
            assert_ne!(GetWindowRgn(hwnd, region).0, 0);
            for x in [0, width - 1] {
                for y in [0, height - 1] {
                    assert!(!contains(x, y));
                }
                assert!(contains(x, height / 2));
            }
            assert!(contains(width / 2, 0));
            assert!(contains(width / 2, height - 1));
            assert!(!contains(width, height / 2));
            assert!(!contains(width / 2, height));
        };
        check_bounds(1240, 820);
        SetWindowPos(hwnd, None, 0, 0, 370, 174, SWP_NOACTIVATE | SWP_NOZORDER).unwrap();
        corners.refresh(None);
        check_bounds(370, 174);
        assert!(contains(6, 6));
        corners.refresh(Some(2.0));
        check_bounds(370, 174);
        assert!(!contains(6, 6));

        let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
        SetWindowLongPtrW(hwnd, GWL_STYLE, style | WS_MAXIMIZE.0 as isize);
        assert!(IsZoomed(hwnd).as_bool());
        corners.refresh(None);
        assert_eq!(GetWindowRgn(hwnd, region).0, 0);
        SetWindowLongPtrW(hwnd, GWL_STYLE, style);
        corners.refresh(None);
        check_bounds(370, 174);
        SetWindowLongPtrW(hwnd, GWL_STYLE, style | WS_MINIMIZE.0 as isize);
        assert!(IsIconic(hwnd).as_bool());
        corners.refresh(Some(1.0));
        check_bounds(370, 174);
        assert!(!contains(6, 6));
        assert!(DeleteObject(region.into()).as_bool());
        DestroyWindow(hwnd).unwrap();
    }
}
