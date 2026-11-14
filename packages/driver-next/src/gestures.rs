//! Gestures, made of the actions a device sends: a click is a move, a press
//! and, a moment later, a release, a drag a press, moves and a release, a
//! swipe a finger down, moved and lifted, a scroll the wheel's clicks one
//! after the other. Each comes out with the time it is meant for, from the
//! gesture's start: a drag's and a swipe's moves, and a scroll's clicks, one
//! at each of the output's refreshes, a drag's on the line between its ends,
//! so a gesture's speed is its own, however busy the machine that sends it.

use std::time::Duration;

use crate::compositor::REFRESH_PERIOD;
use crate::protocol::{Action, MouseButton, Point};

/// Moves the pointer to `point`, and turns the wheel there by `dx` and `dy`
/// clicks, a click of each at each refresh, as a wheel sends each click as an
/// event of its own.
fn scroll(point: Point, dx: i32, dy: i32) -> Vec<Timed> {
    let clicks = dx.unsigned_abs().max(dy.unsigned_abs());
    let mut actions = vec![at(
        Duration::ZERO,
        Action::Move {
            x: point.x,
            y: point.y,
        },
    )];
    actions.extend((0..clicks).map(|click| {
        let step = |delta: i32| (click < delta.unsigned_abs()).then(|| delta.signum());
        at(
            REFRESH_PERIOD * click,
            Action::Wheel {
                dx: step(dx),
                dy: step(dy),
            },
        )
    }));
    actions
}

/// How long a drag or a swipe takes, unless it says.
const DEFAULT_DURATION: Duration = Duration::from_millis(300);
/// How long a click holds its button, and a tap its finger, as a person's
/// quick click does; and how long a double click waits between its clicks.
/// A press and a release at the same instant are no person's: GTK handles
/// the release before what the press opened, such as a menu, shows, and the
/// menu opens otherwise than it does for a person.
const CLICK_HOLD: Duration = Duration::from_millis(50);

/// An action of a gesture, and when it is meant for, from the gesture's
/// start.
#[derive(Debug, Clone)]
pub struct Timed {
    pub at: Duration,
    pub action: Action,
}

/// The actions `action` is made of, if it is a gesture, with `finger` the
/// finger a tap or a swipe puts down unless it says.
///
/// # Errors
///
/// If it clicks no times, or turns the wheel by nothing.
pub fn expand(action: &Action, finger: u32) -> Result<Option<Vec<Timed>>, String> {
    Ok(Some(match action {
        Action::Click {
            x,
            y,
            button,
            count,
        } => click(
            Point { x: *x, y: *y },
            button.unwrap_or(MouseButton::Left),
            count.unwrap_or(1),
        )?,
        Action::Drag {
            from,
            to,
            duration_ms,
            button,
        } => drag(
            *from,
            *to,
            duration(*duration_ms),
            button.unwrap_or(MouseButton::Left),
        ),
        Action::Scroll { x, y, dx, dy } => {
            if dx.unwrap_or(0) == 0 && dy.unwrap_or(0) == 0 {
                return Err("a scroll turns the wheel by at least one click".to_owned());
            }
            scroll(Point { x: *x, y: *y }, dx.unwrap_or(0), dy.unwrap_or(0))
        }
        Action::Tap { x, y } => vec![
            at(
                Duration::ZERO,
                Action::TouchDown {
                    finger,
                    x: *x,
                    y: *y,
                },
            ),
            at(CLICK_HOLD, Action::TouchUp { finger }),
        ],
        Action::Swipe {
            from,
            to,
            duration_ms,
            finger: given,
        } => swipe(*from, *to, duration(*duration_ms), given.unwrap_or(finger)),
        _ => return Ok(None),
    }))
}

fn at(at: Duration, action: Action) -> Timed {
    Timed { at, action }
}

/// A move to `point`, then `count` presses and releases of `button`.
fn click(point: Point, button: MouseButton, count: u32) -> Result<Vec<Timed>, String> {
    if count == 0 {
        return Err("a click clicks at least once".to_owned());
    }
    let mut actions = vec![at(
        Duration::ZERO,
        Action::Move {
            x: point.x,
            y: point.y,
        },
    )];
    for click in 0..count {
        let start = CLICK_HOLD * 2 * click;
        for (time, pressed) in [(start, true), (start + CLICK_HOLD, false)] {
            actions.push(at(time, Action::Button { button, pressed }));
        }
    }
    Ok(actions)
}

/// A press of `button` at `from`, moves to `to`, and a release there.
fn drag(from: Point, to: Point, duration: Duration, button: MouseButton) -> Vec<Timed> {
    let mut actions = vec![
        at(
            Duration::ZERO,
            Action::Move {
                x: from.x,
                y: from.y,
            },
        ),
        at(
            Duration::ZERO,
            Action::Button {
                button,
                pressed: true,
            },
        ),
    ];
    actions.extend(path(from, to, duration, |point| Action::Move {
        x: point.x,
        y: point.y,
    }));
    actions.push(at(
        duration,
        Action::Button {
            button,
            pressed: false,
        },
    ));
    actions
}

/// `finger` down at `from`, moved to `to`, and lifted there.
fn swipe(from: Point, to: Point, duration: Duration, finger: u32) -> Vec<Timed> {
    let mut actions = vec![at(
        Duration::ZERO,
        Action::TouchDown {
            finger,
            x: from.x,
            y: from.y,
        },
    )];
    actions.extend(path(from, to, duration, |point| Action::TouchMove {
        finger,
        x: point.x,
        y: point.y,
    }));
    actions.push(at(duration, Action::TouchUp { finger }));
    actions
}

fn duration(ms: Option<u32>) -> Duration {
    ms.map_or(DEFAULT_DURATION, |ms| Duration::from_millis(u64::from(ms)))
}

/// The moves from `from` to `to` in `duration`, one at each refresh after
/// the start, to the nearest refresh, the last at `to` at the end: at least
/// that one.
fn path(
    from: Point,
    to: Point,
    duration: Duration,
    action: impl Fn(Point) -> Action,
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
        Timed {
            at: duration.mul_f64(fraction),
            action: action(Point {
                x: along(from.x, to.x),
                y: along(from.y, to.y),
            }),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn describe(actions: &[Timed]) -> Vec<String> {
        actions
            .iter()
            .map(|timed| format!("{} {:?}", timed.at.as_millis(), timed.action))
            .collect()
    }

    #[test]
    fn a_double_click_moves_then_clicks_twice() {
        let actions = expand(
            &Action::Click {
                x: 10,
                y: 20,
                button: None,
                count: Some(2),
            },
            0,
        )
        .unwrap()
        .unwrap();
        assert_eq!(
            describe(&actions),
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
        let actions = expand(
            &Action::Drag {
                from: Point { x: 0, y: 0 },
                to: Point { x: 30, y: 60 },
                duration_ms: Some(50),
                button: None,
            },
            0,
        )
        .unwrap()
        .unwrap();
        assert_eq!(
            describe(&actions),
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
            describe(&expand(&swipe(None), 2).unwrap().unwrap()),
            [
                "0 TouchDown { finger: 2, x: 0, y: 0 }",
                "0 TouchMove { finger: 2, x: 0, y: 10 }",
                "0 TouchUp { finger: 2 }",
            ]
        );
        assert!(describe(&expand(&swipe(Some(5)), 2).unwrap().unwrap())[0].contains("finger: 5"));
    }

    #[test]
    fn a_scroll_by_nothing_and_a_click_of_no_clicks_are_errors() {
        let scroll = Action::Scroll {
            x: 0,
            y: 0,
            dx: None,
            dy: Some(0),
        };
        assert!(expand(&scroll, 0).is_err());
        let click = Action::Click {
            x: 0,
            y: 0,
            button: None,
            count: Some(0),
        };
        assert!(expand(&click, 0).is_err());
    }

    #[test]
    fn a_scroll_turns_the_wheel_a_click_at_a_time() {
        let scroll = Action::Scroll {
            x: 4,
            y: 5,
            dx: Some(1),
            dy: Some(-3),
        };
        let timed = expand(&scroll, 0).unwrap().unwrap();
        assert!(matches!(timed[0].action, Action::Move { x: 4, y: 5 }));
        let clicks: Vec<_> = timed[1..]
            .iter()
            .map(|timed| match timed.action {
                Action::Wheel { dx, dy } => (timed.at, dx, dy),
                _ => panic!("not a click: {:?}", timed.action),
            })
            .collect();
        assert_eq!(
            clicks,
            [
                (Duration::ZERO, Some(1), Some(-1)),
                (REFRESH_PERIOD, None, Some(-1)),
                (REFRESH_PERIOD * 2, None, Some(-1)),
            ]
        );
    }

    #[test]
    fn what_is_no_gesture_is_left_as_it_is() {
        assert!(expand(&Action::TouchUp { finger: 0 }, 0).unwrap().is_none());
    }
}
