//! What a person does, as `act` says it, made into the seat's events on a
//! launch's compositor: points moved from the app's window's coordinates to
//! the screen's, keys found on the keyboard's layout, and modifiers held
//! around the keys they modify. Waits are the driver's (driver.rs).

use smithay::input::keyboard::Keycode;
use smithay::utils::{Logical, Point};

use crate::keys::Stroke;
use crate::launch::Launch;
use crate::protocol::{Action, ErrorCode, MouseButton, Space};

/// Linux's codes for the mouse's buttons (linux/input-event-codes.h).
const BTN_LEFT: u32 = 0x110;
const BTN_RIGHT: u32 = 0x111;
const BTN_MIDDLE: u32 = 0x112;

/// Why an action couldn't be done.
pub type ActionError = (ErrorCode, String);

/// Does `action`, which is neither a wait nor `focusMoved`, with its points
/// in `space`.
///
/// # Errors
///
/// If its points are the window's and there is none, or it names a key the
/// layout lacks, or a resize the window refuses.
pub fn perform(launch: &mut Launch, action: &Action, space: Space) -> Result<(), ActionError> {
    let compositor = &mut launch.compositor;
    let point = |x: i32, y: i32| -> Result<Point<f64, Logical>, ActionError> {
        let origin = match space {
            Space::Screen => Point::default(),
            Space::Window => compositor
                .app_window()
                .and_then(|window| compositor.space.element_geometry(window))
                .map(|geometry| geometry.loc)
                .ok_or((ErrorCode::NoWindow, "the app has no window".to_owned()))?,
        };
        Ok((origin + Point::from((x, y))).to_f64())
    };
    match action {
        Action::Move { x, y } => {
            let location = point(*x, *y)?;
            compositor.pointer_move(location);
        }
        Action::Button { button, pressed } => {
            let code = match button {
                MouseButton::Left => BTN_LEFT,
                MouseButton::Right => BTN_RIGHT,
                MouseButton::Middle => BTN_MIDDLE,
            };
            compositor.pointer_button(code, *pressed);
        }
        Action::Wheel { steps } => compositor.wheel(*steps),
        Action::Key { key, pressed } => {
            if key.contains('+') {
                return Err(invalid(format!(
                    "key presses one key: \"{key}\" is a combination, which keys presses"
                )));
            }
            let stroke = launch.keys.combination(key).map_err(invalid)?;
            launch.compositor.key(stroke.key, *pressed);
        }
        Action::Keys { combinations } => {
            for combination in combinations {
                let stroke = launch.keys.combination(combination).map_err(invalid)?;
                press(launch, &stroke);
            }
        }
        Action::Text { text } => {
            for character in text.chars() {
                let stroke = launch.keys.character(character).map_err(invalid)?;
                press(launch, &stroke);
            }
        }
        Action::TouchDown { finger, x, y } => {
            let location = point(*x, *y)?;
            compositor.touch_down(*finger, location);
        }
        Action::TouchMove { finger, x, y } => {
            let location = point(*x, *y)?;
            compositor.touch_move(*finger, location);
        }
        Action::TouchUp { finger } => compositor.touch_up(*finger),
        Action::Resize { width, height } => compositor
            .resize_app_window((*width, *height).into())
            .map_err(invalid)?,
        Action::Wait { .. } | Action::FocusMoved => {
            unreachable!("the driver waits itself")
        }
    }
    Ok(())
}

/// Presses a key with its modifiers held, from the first, and releases them
/// in reverse.
fn press(launch: &mut Launch, stroke: &Stroke) {
    let keys: Vec<Keycode> = stroke
        .modifiers
        .iter()
        .copied()
        .chain([stroke.key])
        .collect();
    for &key in &keys {
        launch.compositor.key(key, true);
    }
    for &key in keys.iter().rev() {
        launch.compositor.key(key, false);
    }
}

fn invalid(message: String) -> ActionError {
    (ErrorCode::InvalidAction, message)
}
