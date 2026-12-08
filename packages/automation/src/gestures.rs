//! Gestures, made of the input a device sends (actions.rs): a click is a move, a press
//! and, a moment later, a release, a drag a press, moves and a release, a
//! swipe a finger down, moved and lifted, a scroll the wheel's clicks one
//! after the other. Each comes out with the time it is meant for, from the
//! gesture's start: a drag's and a swipe's moves, and a scroll's clicks, one
//! at each of the output's refreshes, a drag's on the line between its ends,
//! so a gesture's speed is its own, however busy the machine that sends it.

use std::time::Duration;

use crate::actions::{Input, Timed};
use crate::compositor::REFRESH_PERIOD;
use crate::protocol::{MouseButton, Point};

/// Moves the pointer to `point`, and turns the wheel there by `dx` and `dy`
/// clicks, a click of each at each refresh, as a wheel sends each click as an
/// event of its own.
///
/// # Errors
///
/// If it turns the wheel by nothing.
pub fn scroll(point: Point, dx: i32, dy: i32) -> Result<Vec<Timed>, String> {
    if dx == 0 && dy == 0 {
        return Err("a scroll turns the wheel by at least one click".to_owned());
    }
    let clicks = dx.unsigned_abs().max(dy.unsigned_abs());
    let mut inputs = vec![at(Duration::ZERO, moved(point))];
    inputs.extend((0..clicks).map(|click| {
        let step = |delta: i32| {
            if click < delta.unsigned_abs() {
                delta.signum()
            } else {
                0
            }
        };
        at(
            REFRESH_PERIOD * click,
            Input::Wheel {
                dx: step(dx),
                dy: step(dy),
            },
        )
    }));
    Ok(inputs)
}

/// How long a drag or a swipe takes, unless it says.
const DEFAULT_DURATION: Duration = Duration::from_millis(300);
/// How long a click holds its button, and a tap its finger, as a person's
/// quick click does; and how long a double click waits between its clicks.
/// A press and a release at the same instant are no person's: GTK handles
/// the release before what the press opened, such as a menu, shows, and the
/// menu opens otherwise than it does for a person.
const CLICK_HOLD: Duration = Duration::from_millis(50);

fn at(at: Duration, input: Input) -> Timed {
    Timed { at, input }
}

fn moved(point: Point) -> Input {
    Input::Move {
        x: point.x,
        y: point.y,
    }
}

/// A move to `point`, then `count` presses and releases of `button`.
///
/// # Errors
///
/// If it clicks no times.
pub fn click(point: Point, button: MouseButton, count: u32) -> Result<Vec<Timed>, String> {
    if count == 0 {
        return Err("a click clicks at least once".to_owned());
    }
    let mut inputs = vec![at(Duration::ZERO, moved(point))];
    for click in 0..count {
        let start = CLICK_HOLD * 2 * click;
        for (time, pressed) in [(start, true), (start + CLICK_HOLD, false)] {
            inputs.push(at(time, Input::Button { button, pressed }));
        }
    }
    Ok(inputs)
}

/// `finger` down at `point`, and lifted a moment later.
pub fn tap(point: Point, finger: u32) -> Vec<Timed> {
    vec![
        at(
            Duration::ZERO,
            Input::TouchDown {
                finger,
                x: point.x,
                y: point.y,
            },
        ),
        at(CLICK_HOLD, Input::TouchUp { finger }),
    ]
}

/// A press of `button` at `from`, moves to `to`, and a release there.
pub fn drag(from: Point, to: Point, duration: Duration, button: MouseButton) -> Vec<Timed> {
    let mut inputs = vec![
        at(Duration::ZERO, moved(from)),
        at(
            Duration::ZERO,
            Input::Button {
                button,
                pressed: true,
            },
        ),
    ];
    inputs.extend(path(from, to, duration, moved));
    inputs.push(at(
        duration,
        Input::Button {
            button,
            pressed: false,
        },
    ));
    inputs
}

/// `finger` down at `from`, moved to `to`, and lifted there.
pub fn swipe(from: Point, to: Point, duration: Duration, finger: u32) -> Vec<Timed> {
    let mut inputs = vec![at(
        Duration::ZERO,
        Input::TouchDown {
            finger,
            x: from.x,
            y: from.y,
        },
    )];
    inputs.extend(path(from, to, duration, |point| Input::TouchMove {
        finger,
        x: point.x,
        y: point.y,
    }));
    inputs.push(at(duration, Input::TouchUp { finger }));
    inputs
}

/// How long a drag or a swipe of `ms` takes.
pub fn duration(ms: Option<u32>) -> Duration {
    ms.map_or(DEFAULT_DURATION, |ms| Duration::from_millis(u64::from(ms)))
}

/// The moves from `from` to `to` in `duration`, one at each refresh after
/// the start, to the nearest refresh, the last at `to` at the end: at least
/// that one.
fn path(
    from: Point,
    to: Point,
    duration: Duration,
    input: impl Fn(Point) -> Input,
) -> impl Iterator<Item = Timed> {
    let period = REFRESH_PERIOD.as_nanos();
    let steps = ((duration.as_nanos() + period / 2) / period).max(1);
    let steps = u32::try_from(steps).unwrap_or(u32::MAX);
    (1..=steps).map(move |step| {
        let fraction = f64::from(step) / f64::from(steps);
        #[allow(clippy::cast_possible_truncation)]
        let along = |from: i32, to: i32| {
            (f64::from(from) + (f64::from(to) - f64::from(from)) * fraction).round() as i32
        };
        at(
            duration.mul_f64(fraction),
            input(Point {
                x: along(from.x, to.x),
                y: along(from.y, to.y),
            }),
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::actions::{Step, step};
    use crate::protocol::Action;

    /// The input `action` is, with finger `finger` free.
    fn expand(action: Action, finger: u32) -> Result<Vec<Timed>, String> {
        match step(action, finger)? {
            Step::Input(inputs) => Ok(inputs),
            _ => panic!("not input"),
        }
    }

    fn describe(inputs: &[Timed]) -> Vec<String> {
        inputs
            .iter()
            .map(|timed| format!("{} {:?}", timed.at.as_millis(), timed.input))
            .collect()
    }

    #[test]
    fn a_double_click_moves_then_clicks_twice() {
        let inputs = expand(
            Action::Click {
                x: 10,
                y: 20,
                button: None,
                count: Some(2),
            },
            0,
        )
        .unwrap();
        assert_eq!(
            describe(&inputs),
            [
                "0 Move { x: 10, y: 20 }",
                "0 Button { button: Left, pressed: true }",
                "50 Button { button: Left, pressed: false }",
                "100 Button { button: Left, pressed: true }",
                "150 Button { button: Left, pressed: false }",
            ]
        );
    }

    #[test]
    fn a_drag_moves_at_each_refresh_on_the_line() {
        // 50 ms is three refreshes at 60 Hz.
        let inputs = expand(
            Action::Drag {
                from: Point { x: 0, y: 0 },
                to: Point { x: 30, y: 60 },
                duration_ms: Some(50),
                button: None,
            },
            0,
        )
        .unwrap();
        assert_eq!(
            describe(&inputs),
            [
                "0 Move { x: 0, y: 0 }",
                "0 Button { button: Left, pressed: true }",
                "16 Move { x: 10, y: 20 }",
                "33 Move { x: 20, y: 40 }",
                "50 Move { x: 30, y: 60 }",
                "50 Button { button: Left, pressed: false }",
            ]
        );
    }

    #[test]
    fn a_swipe_takes_the_finger_given_or_a_free_one() {
        let swipe = |finger| Action::Swipe {
            from: Point { x: 0, y: 0 },
            to: Point { x: 0, y: 10 },
            duration_ms: Some(0),
            finger,
        };
        assert_eq!(
            describe(&expand(swipe(None), 2).unwrap()),
            [
                "0 TouchDown { finger: 2, x: 0, y: 0 }",
                "0 TouchMove { finger: 2, x: 0, y: 10 }",
                "0 TouchUp { finger: 2 }",
            ]
        );
        assert!(describe(&expand(swipe(Some(5)), 2).unwrap())[0].contains("finger: 5"));
    }

    #[test]
    fn a_scroll_or_wheel_by_nothing_and_a_click_of_no_clicks_are_errors() {
        let scroll = Action::Scroll {
            x: 0,
            y: 0,
            dx: None,
            dy: Some(0),
        };
        assert!(expand(scroll, 0).is_err());
        let wheel = Action::Wheel {
            dx: Some(0),
            dy: None,
        };
        assert!(expand(wheel, 0).is_err());
        let click = Action::Click {
            x: 0,
            y: 0,
            button: None,
            count: Some(0),
        };
        assert!(expand(click, 0).is_err());
    }

    #[test]
    fn a_scroll_turns_the_wheel_a_click_at_a_time() {
        let scroll = Action::Scroll {
            x: 4,
            y: 5,
            dx: Some(1),
            dy: Some(-3),
        };
        let timed = expand(scroll, 0).unwrap();
        assert!(matches!(timed[0].input, Input::Move { x: 4, y: 5 }));
        let clicks: Vec<_> = timed[1..]
            .iter()
            .map(|timed| match timed.input {
                Input::Wheel { dx, dy } => (timed.at, dx, dy),
                _ => panic!("not a click: {:?}", timed.input),
            })
            .collect();
        assert_eq!(
            clicks,
            [
                (Duration::ZERO, 1, -1),
                (REFRESH_PERIOD, 0, -1),
                (REFRESH_PERIOD * 2, 0, -1),
            ]
        );
    }

    #[test]
    fn input_that_is_no_gesture_comes_at_once() {
        assert_eq!(
            describe(&expand(Action::TouchUp { finger: 0 }, 0).unwrap()),
            ["0 TouchUp { finger: 0 }"]
        );
    }
}
