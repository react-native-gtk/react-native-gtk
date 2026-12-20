//! What a person does, as `act` says it: what each action is to the automation tool
//! (`step`), a device's input, timed, a desktop's action, or a wait; and the
//! input made into the seat's events on a launch's compositor: points moved
//! from a window's coordinates to the screen's, keys found on the keyboard's
//! layout, and modifiers held around the keys they modify. Gestures are made
//! of input first (gestures.rs).

use std::time::Duration;

use smithay::input::keyboard::Keycode;
use smithay::utils::{Logical, Point};

use crate::compositor::Compositor;
use crate::gestures;
use crate::keys::Stroke;
use crate::launch::Headless;
use crate::protocol::{
    self, Action, ErrorCode, Failure, MemoryWarningLevel, MouseButton, Settings, WindowId,
};

/// Linux's codes for the mouse's buttons (linux/input-event-codes.h).
const BTN_LEFT: u32 = 0x110;
const BTN_RIGHT: u32 = 0x111;
const BTN_MIDDLE: u32 = 0x112;
const BTN_SIDE: u32 = 0x113;
const BTN_EXTRA: u32 = 0x114;

/// What an action of `act` is to the automation tool.
pub enum Step {
    /// Input, each at its time from the action's start.
    Input(Vec<Timed>),
    /// A wait, for what takes time on purpose.
    Wait(Duration),
    /// A wait for the keyboard's focus to move.
    FocusMoved,
    /// What the desktop's portal does, done once the app has the answer.
    Desktop(DesktopAction),
    /// The system's warning that memory is low, done once the app has it.
    LowMemoryWarning(MemoryWarningLevel),
    /// Text another app copies.
    Copy(String),
}

/// What the desktop's portal does for a person (protocol.rs says each).
pub enum DesktopAction {
    Notification { id: String, button: Option<String> },
    Open { uris: Vec<String> },
    Activate { action: String },
    ChooseFiles { paths: Vec<String> },
    CancelFileChooser,
    ChangeSettings { settings: Settings },
}

/// What a device sends at one instant, or a window's resize, with points in
/// a window's coordinates.
#[derive(Debug, Clone)]
pub enum Input {
    Move {
        x: i32,
        y: i32,
    },
    Button {
        button: MouseButton,
        pressed: bool,
    },
    /// The wheel's clicks, on one axis or both.
    Wheel {
        dx: i32,
        dy: i32,
    },
    /// A key, by its keysym's name, not a combination.
    Key {
        key: String,
        pressed: bool,
    },
    Keys {
        combinations: Vec<String>,
    },
    Text {
        text: String,
    },
    TouchDown {
        finger: u32,
        x: i32,
        y: i32,
    },
    TouchMove {
        finger: u32,
        x: i32,
        y: i32,
    },
    TouchUp {
        finger: u32,
    },
    Resize {
        width: i32,
        height: i32,
    },
}

/// Input, and when it is meant for, from its action's start.
#[derive(Debug, Clone)]
pub struct Timed {
    pub at: Duration,
    pub input: Input,
}

/// What `action` is, with `finger` the finger a tap or a swipe puts down
/// unless it says.
///
/// # Errors
///
/// If it clicks no times, turns the wheel by nothing, or presses a
/// combination as one key.
pub fn step(action: Action, finger: u32) -> Result<Step, String> {
    let now = |input| {
        Step::Input(vec![Timed {
            at: Duration::ZERO,
            input,
        }])
    };
    Ok(match action {
        Action::Click {
            x,
            y,
            button,
            count,
        } => Step::Input(gestures::click(
            protocol::Point { x, y },
            button.unwrap_or(MouseButton::Left),
            count.unwrap_or(1),
        )?),
        Action::Drag {
            from,
            to,
            duration_ms,
            button,
        } => Step::Input(gestures::drag(
            from,
            to,
            gestures::duration(duration_ms),
            button.unwrap_or(MouseButton::Left),
        )),
        Action::Scroll { x, y, dx, dy } => Step::Input(gestures::scroll(
            protocol::Point { x, y },
            dx.unwrap_or(0),
            dy.unwrap_or(0),
        )?),
        Action::Tap { x, y } => Step::Input(gestures::tap(protocol::Point { x, y }, finger)),
        Action::Swipe {
            from,
            to,
            duration_ms,
            finger: given,
        } => Step::Input(gestures::swipe(
            from,
            to,
            gestures::duration(duration_ms),
            given.unwrap_or(finger),
        )),
        Action::Move { x, y } => now(Input::Move { x, y }),
        Action::Button { button, pressed } => now(Input::Button { button, pressed }),
        Action::Wheel { dx, dy } => {
            let (dx, dy) = (dx.unwrap_or(0), dy.unwrap_or(0));
            if dx == 0 && dy == 0 {
                return Err("a wheel turns by at least one click".to_owned());
            }
            now(Input::Wheel { dx, dy })
        }
        Action::Key { key, pressed } => {
            if key.contains('+') {
                return Err(format!(
                    "key presses one key: \"{key}\" is a combination, which keys presses"
                ));
            }
            now(Input::Key { key, pressed })
        }
        Action::Keys { combinations } => now(Input::Keys { combinations }),
        Action::Text { text } => now(Input::Text { text }),
        Action::TouchDown { finger, x, y } => now(Input::TouchDown { finger, x, y }),
        Action::TouchMove { finger, x, y } => now(Input::TouchMove { finger, x, y }),
        Action::TouchUp { finger } => now(Input::TouchUp { finger }),
        Action::Resize { width, height } => now(Input::Resize { width, height }),
        Action::Wait { ms } => Step::Wait(Duration::from_millis(u64::from(ms))),
        Action::FocusMoved => Step::FocusMoved,
        Action::Notification { id, button } => {
            Step::Desktop(DesktopAction::Notification { id, button })
        }
        Action::Open { uris } if uris.is_empty() => {
            return Err("`open` opens one file or URL at least".to_owned());
        }
        Action::Open { uris } => Step::Desktop(DesktopAction::Open { uris }),
        Action::Activate { action } => Step::Desktop(DesktopAction::Activate { action }),
        Action::ChooseFiles { paths } => Step::Desktop(DesktopAction::ChooseFiles { paths }),
        Action::CancelFileChooser => Step::Desktop(DesktopAction::CancelFileChooser),
        Action::ChangeSettings { settings } => {
            Step::Desktop(DesktopAction::ChangeSettings { settings })
        }
        Action::LowMemoryWarning { level } => Step::LowMemoryWarning(level),
        Action::Copy { text } => Step::Copy(text),
    })
}

/// Sends `input`, with its points `window`'s: the app's main window unless
/// given. Its events are meant for `time`.
///
/// # Errors
///
/// If its points or its resize are a window's and that window doesn't show,
/// or it names a key the layout lacks, or a resize the window refuses.
pub fn perform(
    headless: &mut Headless,
    input: &Input,
    window: Option<WindowId>,
    time: Duration,
) -> Result<(), Failure> {
    let compositor = &mut headless.compositor;
    let point = |x: i32, y: i32| -> Result<Point<f64, Logical>, Failure> {
        let target = compositor.window_or_main(window).map_err(no_window)?;
        let origin = compositor
            .space
            .element_geometry(target)
            .map(|geometry| geometry.loc)
            .unwrap_or_default();
        Ok((origin + Point::from((x, y))).to_f64())
    };
    match input {
        Input::Move { x, y } => {
            let location = point(*x, *y)?;
            compositor.pointer_move(location, time);
        }
        Input::Button { button, pressed } => {
            compositor.pointer_button(button_code(*button), *pressed, time);
        }
        Input::Wheel { dx, dy } => compositor.wheel(*dx, *dy, time),
        Input::Key { key, pressed } => {
            let stroke = headless.keys.combination(key).map_err(invalid)?;
            headless.compositor.key(stroke.key, *pressed, time);
        }
        Input::Keys { combinations } => {
            for combination in combinations {
                let stroke = headless.keys.combination(combination).map_err(invalid)?;
                press(headless, &stroke, time);
            }
        }
        Input::Text { text } => {
            for character in text.chars() {
                let stroke = headless.keys.character(character).map_err(invalid)?;
                press(headless, &stroke, time);
            }
        }
        Input::TouchDown { finger, x, y } => {
            let location = point(*x, *y)?;
            compositor.touch_down(*finger, location, time);
        }
        Input::TouchMove { finger, x, y } => {
            let location = point(*x, *y)?;
            compositor.touch_move(*finger, location, time);
        }
        Input::TouchUp { finger } => compositor.touch_up(*finger, time),
        Input::Resize { width, height } => {
            let target = compositor.window_or_main(window).map_err(no_window)?;
            Compositor::resize_window(target, (*width, *height).into()).map_err(invalid)?;
        }
    }
    Ok(())
}

/// Presses a key with its modifiers held, from the first, and releases them
/// in reverse.
fn press(headless: &mut Headless, stroke: &Stroke, time: Duration) {
    let keys: Vec<Keycode> = stroke
        .modifiers
        .iter()
        .copied()
        .chain([stroke.key])
        .collect();
    for &key in &keys {
        headless.compositor.key(key, true, time);
    }
    for &key in keys.iter().rev() {
        headless.compositor.key(key, false, time);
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

fn invalid(message: String) -> Failure {
    (ErrorCode::InvalidAction, message)
}

fn no_window(message: String) -> Failure {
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
