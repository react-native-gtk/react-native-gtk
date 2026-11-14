//! What a person does, as `act` says it, made into the seat's events on a
//! launch's compositor: points moved from a window's coordinates to the
//! screen's, keys found on the keyboard's layout, and modifiers held
//! around the keys they modify. Waits are the driver's (driver.rs), and
//! gestures are made of these actions first (gestures.rs).

use std::time::Duration;

use smithay::input::keyboard::Keycode;
use smithay::utils::{Logical, Point};

use crate::compositor::Compositor;
use crate::keys::Stroke;
use crate::launch::Launch;
use crate::protocol::{Action, ErrorCode, MouseButton, Space, WindowId};

/// Linux's codes for the mouse's buttons (linux/input-event-codes.h).
const BTN_LEFT: u32 = 0x110;
const BTN_RIGHT: u32 = 0x111;
const BTN_MIDDLE: u32 = 0x112;
const BTN_SIDE: u32 = 0x113;
const BTN_EXTRA: u32 = 0x114;

/// Why an action couldn't be done.
pub type ActionError = (ErrorCode, String);

/// Does `action`, which is neither a wait, `focusMoved` nor a gesture, with
/// its points in `space`, and `window`'s if they are a window's: the app's
/// main window unless given. Its events are meant for `time`.
///
/// # Errors
///
/// If its points or its resize are a window's and that window doesn't show,
/// or it names a key the layout lacks, or a resize the window refuses.
pub fn perform(
    launch: &mut Launch,
    action: &Action,
    space: Space,
    window: Option<WindowId>,
    time: Duration,
) -> Result<(), ActionError> {
    let compositor = &mut launch.compositor;
    let point = |x: i32, y: i32| -> Result<Point<f64, Logical>, ActionError> {
        let origin = match space {
            Space::Screen => Point::default(),
            Space::Window => {
                let target = compositor.window_or_main(window).map_err(no_window)?;
                compositor
                    .space
                    .element_geometry(target)
                    .map(|geometry| geometry.loc)
                    .unwrap_or_default()
            }
        };
        Ok((origin + Point::from((x, y))).to_f64())
    };
    match action {
        Action::Move { x, y } => {
            let location = point(*x, *y)?;
            compositor.pointer_move(location, time);
        }
        Action::Button { button, pressed } => {
            compositor.pointer_button(button_code(*button), *pressed, time);
        }
        Action::Wheel { dx, dy } => {
            let (dx, dy) = (dx.unwrap_or(0), dy.unwrap_or(0));
            if dx == 0 && dy == 0 {
                return Err(invalid("a wheel turns by at least one click".to_owned()));
            }
            compositor.wheel(dx, dy, time);
        }
        Action::Key { key, pressed } => {
            if key.contains('+') {
                return Err(invalid(format!(
                    "key presses one key: \"{key}\" is a combination, which keys presses"
                )));
            }
            let stroke = launch.keys.combination(key).map_err(invalid)?;
            launch.compositor.key(stroke.key, *pressed, time);
        }
        Action::Keys { combinations } => {
            for combination in combinations {
                let stroke = launch.keys.combination(combination).map_err(invalid)?;
                press(launch, &stroke, time);
            }
        }
        Action::Text { text } => {
            for character in text.chars() {
                let stroke = launch.keys.character(character).map_err(invalid)?;
                press(launch, &stroke, time);
            }
        }
        Action::TouchDown { finger, x, y } => {
            let location = point(*x, *y)?;
            compositor.touch_down(*finger, location, time);
        }
        Action::TouchMove { finger, x, y } => {
            let location = point(*x, *y)?;
            compositor.touch_move(*finger, location, time);
        }
        Action::TouchUp { finger } => compositor.touch_up(*finger, time),
        Action::Resize { width, height } => {
            let target = compositor.window_or_main(window).map_err(no_window)?;
            Compositor::resize_window(target, (*width, *height).into()).map_err(invalid)?;
        }
        Action::Wait { .. } | Action::FocusMoved => {
            unreachable!("the driver waits itself")
        }
        Action::Click { .. }
        | Action::Drag { .. }
        | Action::Scroll { .. }
        | Action::Tap { .. }
        | Action::Swipe { .. } => unreachable!("the driver makes gestures into actions first"),
    }
    Ok(())
}

/// Presses a key with its modifiers held, from the first, and releases them
/// in reverse.
fn press(launch: &mut Launch, stroke: &Stroke, time: Duration) {
    let keys: Vec<Keycode> = stroke
        .modifiers
        .iter()
        .copied()
        .chain([stroke.key])
        .collect();
    for &key in &keys {
        launch.compositor.key(key, true, time);
    }
    for &key in keys.iter().rev() {
        launch.compositor.key(key, false, time);
    }
}

/// A mouse button's code, as Linux has it.
fn button_code(button: MouseButton) -> u32 {
    match button {
        MouseButton::Left => BTN_LEFT,
        MouseButton::Right => BTN_RIGHT,
        MouseButton::Middle => BTN_MIDDLE,
        MouseButton::Back => BTN_SIDE,
        MouseButton::Forward => BTN_EXTRA,
    }
}

fn invalid(message: String) -> ActionError {
    (ErrorCode::InvalidAction, message)
}

fn no_window(message: String) -> ActionError {
    (ErrorCode::NoWindow, message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_side_buttons_are_linuxs_side_and_extra() {
        // Which GDK gives apps as buttons 8 and 9.
        assert_eq!(button_code(MouseButton::Back), 0x113);
        assert_eq!(button_code(MouseButton::Forward), 0x114);
    }
}
