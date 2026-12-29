use std::sync::Mutex;
use windows::Win32::{
    Foundation::{HWND, RECT},
    Graphics::Gdi::{CreateRoundRectRgn, DeleteObject, SetWindowRgn},
    UI::WindowsAndMessaging::{GetWindowRect, IsIconic, IsZoomed},
};

#[derive(Clone, Copy, PartialEq, Eq)]
enum Shape {
    Square,
    Rounded {
        width: i32,
        height: i32,
        diameter: i32,
    },
}

impl Shape {
    fn apply(self, hwnd: HWND) -> bool {
        unsafe {
            let Self::Rounded {
                width,
                height,
                diameter,
            } = self
            else {
                return SetWindowRgn(hwnd, None, true) != 0;
            };
            // GDI excludes the last row and column of a rounded rectangle.
            let region = CreateRoundRectRgn(0, 0, width + 1, height + 1, diameter, diameter);
            if region.is_invalid() {
                return false;
            }
            // Windows takes ownership of the region only on success.
            if SetWindowRgn(hwnd, Some(region), true) == 0 {
                let _ = DeleteObject(region.into());
                return false;
            }
            true
        }
    }
}

struct State {
    scale: f64,
    applied: Option<Shape>,
}

pub struct WindowCorners {
    handle: isize,
    state: Mutex<State>,
}

impl WindowCorners {
    pub fn new(handle: isize, scale: f64) -> Self {
        let corners = Self {
            handle,
            state: Mutex::new(State {
                scale,
                applied: None,
            }),
        };
        corners.refresh(None);
        corners
    }

    pub fn refresh(&self, scale: Option<f64>) {
        // SetWindowRgn can itself send window position notifications.
        let Ok(mut state) = self.state.try_lock() else {
            return;
        };
        if let Some(scale) = scale {
            state.scale = scale;
        }
        let hwnd = HWND(self.handle as _);
        let mut rect = RECT::default();
        let shape = unsafe {
            if IsIconic(hwnd).as_bool() {
                return;
            }
            if IsZoomed(hwnd).as_bool() {
                Shape::Square
            } else {
                if GetWindowRect(hwnd, &mut rect).is_err() {
                    return;
                }
                let width = rect.right - rect.left;
                let height = rect.bottom - rect.top;
                if width <= 0 || height <= 0 {
                    return;
                }
                Shape::Rounded {
                    width,
                    height,
                    diameter: (28.0 * state.scale).round() as i32,
                }
            }
        };
        if state.applied != Some(shape) && shape.apply(hwnd) {
            state.applied = Some(shape);
        }
    }
}
