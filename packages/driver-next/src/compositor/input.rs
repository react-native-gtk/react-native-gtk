//! The seat's input, as a person's mouse, keyboard and finger make it: each
//! event goes to the surface under the pointer or the finger, or with the
//! keyboard's focus, through Smithay's seat, grabs included, as a real
//! device's would. A press on a window that isn't active activates it, as
//! Weston's shells do. The compositor keeps what is pressed, to release it
//! when input stops halfway.

use smithay::backend::input::{Axis, AxisSource, ButtonState, InputTime, KeyState};
use smithay::input::keyboard::{FilterResult, Keycode};
use smithay::input::pointer::{AxisFrame, ButtonEvent, CursorImageStatus, MotionEvent};
use smithay::input::touch::{DownEvent, MotionEvent as TouchMotionEvent, UpEvent};
use smithay::reexports::wayland_protocols::xdg::shell::server::xdg_toplevel;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;
use smithay::utils::{Logical, Point, SERIAL_COUNTER, Size};
use smithay::wayland::compositor::with_states;
use smithay::wayland::shell::xdg::SurfaceCachedState;

use super::Compositor;

/// One wheel click: 15 units of scrolling, as libinput reports a mouse's, and
/// one discrete step, 120 in high resolution.
const WHEEL_STEP: f64 = 15.0;
const WHEEL_STEP_V120: i32 = 120;

/// What is pressed, which `release_all` releases.
#[derive(Default)]
pub struct Pressed {
    buttons: Vec<u32>,
    keys: Vec<Keycode>,
    touches: Vec<u32>,
}

impl Compositor {
    /// Moves the pointer to `location`, on the screen.
    pub fn pointer_move(&mut self, location: Point<f64, Logical>) {
        let Some(pointer) = self.seat.get_pointer() else {
            return;
        };
        let under = self.surface_under(location);
        pointer.motion(
            self,
            under,
            &MotionEvent {
                location,
                serial: SERIAL_COUNTER.next_serial(),
                time: InputTime::now(),
            },
        );
        pointer.frame(self);
    }

    /// Presses or releases a button (Linux's code, as `BTN_LEFT`), where the
    /// pointer is. A press activates the window under it.
    pub fn pointer_button(&mut self, button: u32, pressed: bool) {
        let Some(pointer) = self.seat.get_pointer() else {
            return;
        };
        if pressed {
            self.activate_at(pointer.current_location());
            self.pressed.buttons.push(button);
        } else {
            self.pressed.buttons.retain(|&held| held != button);
        }
        pointer.button(
            self,
            &ButtonEvent {
                serial: SERIAL_COUNTER.next_serial(),
                time: InputTime::now(),
                button,
                state: if pressed {
                    ButtonState::Pressed
                } else {
                    ButtonState::Released
                },
            },
        );
        pointer.frame(self);
    }

    /// Turns the wheel `steps` clicks, down for positive steps.
    pub fn wheel(&mut self, steps: i32) {
        let Some(pointer) = self.seat.get_pointer() else {
            return;
        };
        let frame = AxisFrame::new(InputTime::now())
            .source(AxisSource::Wheel)
            .value(Axis::Vertical, WHEEL_STEP * f64::from(steps))
            .v120(Axis::Vertical, WHEEL_STEP_V120 * steps);
        pointer.axis(self, frame);
        pointer.frame(self);
    }

    /// Presses or releases a key, by its xkb keycode, for the surface with
    /// the keyboard's focus.
    pub fn key(&mut self, key: Keycode, pressed: bool) {
        let Some(keyboard) = self.seat.get_keyboard() else {
            return;
        };
        if pressed {
            self.pressed.keys.push(key);
        } else {
            self.pressed.keys.retain(|&held| held != key);
        }
        keyboard.input::<(), _>(
            self,
            key,
            if pressed {
                KeyState::Pressed
            } else {
                KeyState::Released
            },
            SERIAL_COUNTER.next_serial(),
            InputTime::now(),
            |_, _, _| FilterResult::Forward,
        );
    }

    /// Puts finger `slot` down at `location`, on the screen. It activates the
    /// window under it.
    pub fn touch_down(&mut self, slot: u32, location: Point<f64, Logical>) {
        let Some(touch) = self.seat.get_touch() else {
            return;
        };
        self.activate_at(location);
        self.pressed.touches.push(slot);
        let under = self.surface_under(location);
        touch.down(
            self,
            under,
            &DownEvent {
                slot: Some(slot).into(),
                location,
                serial: SERIAL_COUNTER.next_serial(),
                time: InputTime::now(),
            },
        );
        touch.frame(self);
    }

    /// Moves finger `slot` to `location`, on the screen.
    pub fn touch_move(&mut self, slot: u32, location: Point<f64, Logical>) {
        let Some(touch) = self.seat.get_touch() else {
            return;
        };
        let under = self.surface_under(location);
        touch.motion(
            self,
            under,
            &TouchMotionEvent {
                slot: Some(slot).into(),
                location,
                time: InputTime::now(),
            },
        );
        touch.frame(self);
    }

    /// Lifts finger `slot`.
    pub fn touch_up(&mut self, slot: u32) {
        let Some(touch) = self.seat.get_touch() else {
            return;
        };
        self.pressed.touches.retain(|&held| held != slot);
        touch.up(
            self,
            &UpEvent {
                slot: Some(slot).into(),
                serial: SERIAL_COUNTER.next_serial(),
                time: InputTime::now(),
            },
        );
        touch.frame(self);
    }

    /// Releases whatever is still pressed, as when input stops between a
    /// press and its release.
    pub fn release_all(&mut self) {
        for button in std::mem::take(&mut self.pressed.buttons) {
            self.pointer_button(button, false);
        }
        for key in std::mem::take(&mut self.pressed.keys) {
            self.key(key, false);
        }
        for slot in std::mem::take(&mut self.pressed.touches) {
            self.touch_up(slot);
        }
    }

    /// Resizes the app's window to `size`, its window geometry, as dragging
    /// its edge does: a configure of that size, within its minimum and
    /// maximum sizes.
    ///
    /// # Errors
    ///
    /// If the app has no window, or it fills the screen.
    pub fn resize_app_window(&mut self, size: Size<i32, Logical>) -> Result<(), String> {
        let toplevel = self
            .app_window()
            .and_then(|window| window.toplevel().cloned())
            .ok_or("the app has no window")?;
        let fills_screen = toplevel.with_committed_state(|state| {
            state.is_some_and(|state| {
                state.states.contains(xdg_toplevel::State::Fullscreen)
                    || state.states.contains(xdg_toplevel::State::Maximized)
            })
        });
        if fills_screen {
            return Err(
                "the window fills the screen, which a window in `fullscreen` does".to_owned(),
            );
        }
        let (min, max) = with_states(toplevel.wl_surface(), |states| {
            let mut cached = states.cached_state.get::<SurfaceCachedState>();
            let current = cached.current();
            (current.min_size, current.max_size)
        });
        let clamp = |size: i32, min: i32, max: i32| {
            let size = if max > 0 { size.min(max) } else { size };
            size.max(min)
        };
        toplevel.with_pending_state(|state| {
            state.size = Some((clamp(size.w, min.w, max.w), clamp(size.h, min.h, max.h)).into());
        });
        toplevel.send_pending_configure();
        Ok(())
    }

    /// The cursor the app shows under the pointer, as a CSS cursor name,
    /// `none` or `custom`, or nothing if the pointer is over no surface.
    pub fn cursor_name(&self) -> Option<String> {
        self.seat.get_pointer()?.current_focus()?;
        Some(match &self.cursor {
            CursorImageStatus::Hidden => "none".to_owned(),
            CursorImageStatus::Named(icon) => icon.name().to_owned(),
            CursorImageStatus::Surface(_) => "custom".to_owned(),
        })
    }

    /// The surface with the keyboard's focus.
    pub fn keyboard_focus(&self) -> Option<WlSurface> {
        self.seat.get_keyboard()?.current_focus()
    }
}
