//! How the compositor shows windows (xdg-shell): where they go, at what size,
//! which is active and has the keyboard, and where popups open. Each window
//! gets an id as it first maps, `w1`, `w2`, which is how requests name it;
//! the app's main window is the first of those without a parent that still
//! shows.
//!
//! In `Fullscreen`, a window without a parent fills the output, and one with
//! a parent, such as a dialog's, takes its own size; in `Windowed`, each
//! window takes its own size, as on a desktop. Windows are placed by their
//! window geometry, their shadows left out, as Mutter places a window's
//! frame: a dialog centered on its parent, another window centered on the
//! output, or beside the others where it overlaps none (`placement`). In both, a window that maps is activated and gets the keyboard focus,
//! and when one goes, the window above the others gets them back.

use smithay::desktop::{
    PopupKeyboardGrab, PopupKind, PopupManager, PopupPointerGrab, PopupUngrabStrategy, Window,
    find_popup_root_surface, get_popup_toplevel_coords,
};
use smithay::input::Seat;
use smithay::input::pointer::Focus;
use smithay::reexports::wayland_protocols::xdg::shell::server::xdg_toplevel;
use smithay::reexports::wayland_server::protocol::{wl_output, wl_seat, wl_surface::WlSurface};
use smithay::reexports::wayland_server::{DisplayHandle, Resource};
use smithay::utils::{Logical, Point, Rectangle, SERIAL_COUNTER, Serial};
use smithay::wayland::compositor::{self, with_states};
use smithay::wayland::shell::xdg::{
    PopupSurface, PositionerState, ToplevelSurface, XdgPopupSurfaceData, XdgShellHandler,
    XdgShellState, XdgToplevelSurfaceData,
};

use super::Compositor;
use crate::protocol::WindowId;

/// How top-level windows show.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowMode {
    /// A window without a parent fills the output, as Weston's kiosk shell
    /// shows it.
    Fullscreen,
    /// A window takes its own size, as on a desktop.
    Windowed,
}

/// The xdg-shell global, offering what Weston's shells offer: maximizing,
/// fullscreen and minimizing, and no window menu.
pub fn new_state(dh: &DisplayHandle) -> XdgShellState {
    XdgShellState::new_with_capabilities::<Compositor>(
        dh,
        [
            xdg_toplevel::WmCapabilities::Maximize,
            xdg_toplevel::WmCapabilities::Fullscreen,
            xdg_toplevel::WmCapabilities::Minimize,
        ],
    )
}

impl XdgShellHandler for Compositor {
    fn xdg_shell_state(&mut self) -> &mut XdgShellState {
        &mut self.xdg_shell_state
    }

    fn new_toplevel(&mut self, surface: ToplevelSurface) {
        self.unmapped.push(Window::new_wayland_window(surface));
    }

    fn new_popup(&mut self, surface: PopupSurface, _positioner: PositionerState) {
        self.unconstrain_popup(&surface);
        // A popup whose parent has gone is the client's error, which the
        // protocol reports.
        let _ = self.popups.track_popup(PopupKind::Xdg(surface));
    }

    fn reposition_request(
        &mut self,
        surface: PopupSurface,
        positioner: PositionerState,
        token: u32,
    ) {
        surface.with_pending_state(|state| {
            state.geometry = positioner.get_geometry();
            state.positioner = positioner;
        });
        self.unconstrain_popup(&surface);
        surface.send_repositioned(token);
    }

    fn grab(&mut self, surface: PopupSurface, seat: wl_seat::WlSeat, serial: Serial) {
        let Some(seat) = Seat::<Self>::from_resource(&seat) else {
            return;
        };
        let kind = PopupKind::Xdg(surface);
        let Ok(root) = find_popup_root_surface(&kind) else {
            return;
        };
        let Ok(mut grab) = self.popups.grab_popup(root, kind, &seat, serial) else {
            return;
        };
        if let Some(keyboard) = seat.get_keyboard() {
            if keyboard.is_grabbed()
                && !(keyboard.has_grab(serial)
                    || keyboard.has_grab(grab.previous_serial().unwrap_or(serial)))
            {
                grab.ungrab(PopupUngrabStrategy::All);
                return;
            }
            keyboard.set_focus(self, grab.current_grab(), serial);
            keyboard.set_grab(self, PopupKeyboardGrab::new(&grab), serial);
        }
        if let Some(pointer) = seat.get_pointer() {
            if pointer.is_grabbed()
                && !(pointer.has_grab(serial)
                    || pointer.has_grab(grab.previous_serial().unwrap_or_else(|| grab.serial())))
            {
                grab.ungrab(PopupUngrabStrategy::All);
                return;
            }
            pointer.set_grab(self, PopupPointerGrab::new(&grab), serial, Focus::Keep);
        }
    }

    fn maximize_request(&mut self, surface: ToplevelSurface) {
        let size = self.output_geometry().size;
        surface.with_pending_state(|state| {
            state.states.set(xdg_toplevel::State::Maximized);
            state.size = Some(size);
        });
        self.place_mapped(surface.wl_surface());
        surface.send_pending_configure();
    }

    fn unmaximize_request(&mut self, surface: ToplevelSurface) {
        surface.with_pending_state(|state| {
            state.states.unset(xdg_toplevel::State::Maximized);
            state.size = None;
        });
        surface.send_pending_configure();
    }

    fn fullscreen_request(
        &mut self,
        surface: ToplevelSurface,
        _output: Option<wl_output::WlOutput>,
    ) {
        let size = self.output_geometry().size;
        surface.with_pending_state(|state| {
            state.states.set(xdg_toplevel::State::Fullscreen);
            state.size = Some(size);
        });
        self.place_mapped(surface.wl_surface());
        surface.send_pending_configure();
    }

    fn unfullscreen_request(&mut self, surface: ToplevelSurface) {
        surface.with_pending_state(|state| {
            state.states.unset(xdg_toplevel::State::Fullscreen);
            state.size = None;
        });
        surface.send_pending_configure();
    }

    fn popup_destroyed(&mut self, surface: PopupSurface) {
        // As Weston does, at once rather than on the next event, as Smithay's
        // grabs would: once a window's last popup goes, its grab of the seat
        // ends, so the pointer's next move reaches the surface under it; and
        // the keyboard's focus goes back to the popup's parent, a menu or the
        // window.
        let (Some(keyboard), Some(pointer)) = (self.seat.get_keyboard(), self.seat.get_pointer())
        else {
            return;
        };
        self.popups.cleanup();
        self.scene_changed();
        let had_focus = keyboard
            .current_focus()
            .is_none_or(|focus| &focus == surface.wl_surface() || !focus.is_alive());
        let Some(parent) = surface.get_parent_surface().filter(Resource::is_alive) else {
            return;
        };
        let mut root = parent.clone();
        while let Some(popup) = self.popups.find_popup(&root) {
            match find_popup_root_surface(&popup) {
                Ok(surface) => root = surface,
                Err(_) => break,
            }
        }
        if PopupManager::popups_for_surface(&root).next().is_none() {
            if pointer.is_grabbed() {
                let time = self.stamp(self.now());
                pointer.unset_grab(self, SERIAL_COUNTER.next_serial(), time);
            }
            if keyboard.is_grabbed() {
                keyboard.unset_grab(self);
            }
        }
        if had_focus {
            keyboard.set_focus(self, Some(parent), SERIAL_COUNTER.next_serial());
        }
        self.update_pointer_focus();
    }

    fn toplevel_destroyed(&mut self, surface: ToplevelSurface) {
        self.unmapped
            .retain(|window| window.toplevel() != Some(&surface));
        let mapped = self
            .space
            .elements()
            .find(|window| window.toplevel() == Some(&surface))
            .cloned();
        if let Some(window) = mapped {
            self.unmap(&window);
            self.scene_changed();
        }
    }
}

impl Compositor {
    /// Acts on a commit of `surface`, if it is a window's or a popup's: sends
    /// a new window its first configure, maps it once it has a buffer, and
    /// unmaps it once it has none.
    pub(super) fn handle_shell_commit(&mut self, surface: &WlSurface) {
        if let Some(index) = self
            .unmapped
            .iter()
            .position(|window| window.toplevel().is_some_and(|t| t.wl_surface() == surface))
        {
            let window = self.unmapped[index].clone();
            let toplevel = window
                .toplevel()
                .expect("windows here are top-level")
                .clone();
            if !initial_configure_sent(surface) {
                self.size_for_mode(&toplevel);
                toplevel.send_configure();
            } else if has_buffer(surface) {
                self.unmapped.remove(index);
                window.on_commit();
                self.map(window);
            }
        } else if let Some(window) = self.mapped_window(surface) {
            if has_buffer(surface) {
                window.on_commit();
                self.place_mapped(surface);
            } else {
                // Unmapped by the client: it maps again as a new window does.
                self.unmap(&window);
                self.unmapped.push(window);
            }
        } else if let Some(window) = self.window_of_subsurface(surface) {
            window.on_commit();
        }

        self.popups.commit(surface);
        if let Some(PopupKind::Xdg(popup)) = self.popups.find_popup(surface)
            && !popup.is_initial_configure_sent()
        {
            // The initial configure is always allowed.
            let _ = popup.send_configure();
        }
    }

    /// Gives a new window the state and size its mode gives it, before its
    /// first configure: in `Fullscreen`, the output's size, if it has no
    /// parent.
    fn size_for_mode(&self, toplevel: &ToplevelSurface) {
        if self.mode == WindowMode::Fullscreen && toplevel.parent().is_none() {
            let size = self.output_geometry().size;
            toplevel.with_pending_state(|state| {
                state.states.set(xdg_toplevel::State::Fullscreen);
                state.size = Some(size);
            });
        }
    }

    /// Maps a window that has its first buffer, where its mode places it, and
    /// activates it, as Weston does: the keyboard's focus, the output's enter,
    /// then the configure that says it is active.
    fn map(&mut self, window: Window) {
        let toplevel = window
            .toplevel()
            .expect("windows here are top-level")
            .clone();
        // A window the client unmapped and maps again keeps its id.
        let id = WindowId(self.next_window_id);
        if window.user_data().insert_if_missing(|| id) {
            self.next_window_id += 1;
        }
        let location = self.placement(&window);
        self.space.map_element(window, location, true);
        self.focus(Some(toplevel.wl_surface().clone()));
        self.space.refresh();
        self.send_pending_configures();
        self.update_pointer_focus();
    }

    /// Unmaps a window, and activates and focuses the window left above the
    /// others.
    fn unmap(&mut self, window: &Window) {
        self.space.unmap_elem(window);
        let top = self.space.elements().last().cloned();
        if let Some(top) = &top {
            self.space.raise_element(top, true);
        }
        self.focus(top.and_then(|top| top.toplevel().map(|t| t.wl_surface().clone())));
        self.space.refresh();
        self.send_pending_configures();
        self.update_pointer_focus();
    }

    /// The windows that show, in the order they first showed.
    pub fn windows(&self) -> Vec<&Window> {
        let mut windows: Vec<&Window> = self.space.elements().collect();
        windows.sort_by_key(|window| window_id(window));
        windows
    }

    /// The window with the id `id`, if it shows.
    pub fn window(&self, id: WindowId) -> Option<&Window> {
        self.space
            .elements()
            .find(|window| window_id(window) == Some(id))
    }

    /// The app's main window: of the windows without a parent that show, the
    /// first to have shown.
    pub fn main_window(&self) -> Option<&Window> {
        self.windows()
            .into_iter()
            .find(|window| window.toplevel().is_some_and(|t| t.parent().is_none()))
    }

    /// The window `id` names, or the app's main window without one.
    ///
    /// # Errors
    ///
    /// What to say when that window doesn't show.
    pub fn window_or_main(&self, id: Option<WindowId>) -> Result<&Window, String> {
        match id {
            Some(id) => self
                .window(id)
                .ok_or_else(|| format!("the app has no window {id}")),
            None => self
                .main_window()
                .ok_or_else(|| "the app has no window".to_owned()),
        }
    }

    /// The app's main window, once it shows and has the keyboard focus.
    pub fn focused_main_window(&self) -> Option<&Window> {
        let window = self.main_window()?;
        let focus = self.seat.get_keyboard()?.current_focus()?;
        (window.toplevel()?.wl_surface() == &focus).then_some(window)
    }

    /// Whether a window or a popup has yet to acknowledge a configure the
    /// compositor sent it: it hasn't taken the size or the state it was
    /// given.
    pub fn awaits_configure_ack(&self) -> bool {
        let windows = self
            .space
            .elements()
            .chain(&self.unmapped)
            .filter_map(Window::toplevel)
            .any(|toplevel| {
                with_states(toplevel.wl_surface(), |states| {
                    states
                        .data_map
                        .get::<XdgToplevelSurfaceData>()
                        .and_then(|data| data.lock().ok())
                        .is_some_and(|data| !data.pending_configures().is_empty())
                })
            });
        windows
            || self.space.elements().any(|window| {
                window.toplevel().is_some_and(|toplevel| {
                    PopupManager::popups_for_surface(toplevel.wl_surface()).any(|(popup, _)| {
                        with_states(popup.wl_surface(), |states| {
                            states
                                .data_map
                                .get::<XdgPopupSurfaceData>()
                                .and_then(|data| data.lock().ok())
                                .is_some_and(|data| !data.pending_configures().is_empty())
                        })
                    })
                })
            })
    }

    /// The id of the window a window is a dialog of, if that one shows.
    pub fn parent_id(&self, window: &Window) -> Option<WindowId> {
        let parent = window.toplevel()?.parent()?;
        self.mapped_window(&parent).as_ref().and_then(window_id)
    }

    /// The mapped window whose surface `surface` is.
    fn mapped_window(&self, surface: &WlSurface) -> Option<Window> {
        self.space
            .elements()
            .find(|window| window.toplevel().is_some_and(|t| t.wl_surface() == surface))
            .cloned()
    }

    /// Places a mapped window again, if its mode places it by its size: a
    /// window that fills the output, as its size changes.
    fn place_mapped(&mut self, surface: &WlSurface) {
        let Some(window) = self.mapped_window(surface) else {
            return;
        };
        let fills_output = window.toplevel().is_some_and(|toplevel| {
            toplevel.with_committed_state(|state| {
                state.is_some_and(|state| {
                    state.states.contains(xdg_toplevel::State::Fullscreen)
                        || state.states.contains(xdg_toplevel::State::Maximized)
                })
            })
        });
        if fills_output {
            let location = self.placement(&window);
            if self.space.element_location(&window) != Some(location) {
                self.space.map_element(window, location, false);
                self.space.refresh();
            }
        }
    }

    /// Where a window goes, as its location in the space: its window
    /// geometry's top left corner, its shadow left out, as Mutter places a
    /// window's frame. A dialog is centered on its parent. Another window is
    /// centered on the output, if it overlaps no window there, or else goes
    /// beside one where it overlaps none, as Mutter's first fit places it:
    /// right of it, left, below or above; or centered, when it fits nowhere.
    /// On an axis it doesn't fit on, it goes at the output's edge. A window
    /// that fills the output is as large as it.
    fn placement(&self, window: &Window) -> Point<i32, Logical> {
        let output = self.output_geometry();
        let size = window.geometry().size;
        // Centered on `area`, then moved onto the output.
        let centered = |area: Rectangle<i32, Logical>| {
            let axis =
                |start: i32, length: i32, size: i32, output_start: i32, output_length: i32| {
                    let last = output_start + (output_length - size).max(0);
                    (start + (length - size) / 2).clamp(output_start, last)
                };
            Point::from((
                axis(area.loc.x, area.size.w, size.w, output.loc.x, output.size.w),
                axis(area.loc.y, area.size.h, size.h, output.loc.y, output.size.h),
            ))
        };
        let parent = window
            .toplevel()
            .and_then(ToplevelSurface::parent)
            .and_then(|parent| self.mapped_window(&parent));
        if let Some(parent) = parent {
            return centered(self.space.element_geometry(&parent).unwrap_or(output));
        }
        let others: Vec<Rectangle<i32, Logical>> = self
            .space
            .elements()
            .filter(|other| *other != window)
            .filter_map(|other| self.space.element_geometry(other))
            .collect();
        let fits = |location: Point<i32, Logical>| {
            let area = Rectangle::new(location, size);
            output.contains_rect(area) && !others.iter().any(|other| other.overlaps(area))
        };
        let center = centered(output);
        std::iter::once(center)
            .chain(others.iter().flat_map(|other| {
                [
                    Point::from((other.loc.x + other.size.w, other.loc.y)),
                    Point::from((other.loc.x - size.w, other.loc.y)),
                    Point::from((other.loc.x, other.loc.y + other.size.h)),
                    Point::from((other.loc.x, other.loc.y - size.h)),
                ]
            }))
            .find(|location| fits(*location))
            .unwrap_or(center)
    }

    /// Asks each window to close, as a person closing it does.
    pub fn close_windows(&self) {
        for window in self.space.elements().chain(&self.unmapped) {
            if let Some(toplevel) = window.toplevel() {
                toplevel.send_close();
            }
        }
    }

    /// Activates the window under `location`, if another is active, and gives
    /// it the keyboard's focus, as a press on it does on a desktop.
    pub(super) fn activate_at(&mut self, location: Point<f64, Logical>) {
        let Some((window, _)) = self.space.element_under(location) else {
            return;
        };
        let window = window.clone();
        if self.space.elements().last() == Some(&window) {
            return;
        }
        self.space.raise_element(&window, true);
        self.focus(
            window
                .toplevel()
                .map(|toplevel| toplevel.wl_surface().clone()),
        );
        self.send_pending_configures();
    }

    /// Gives the keyboard's focus to `surface`, or to nothing.
    fn focus(&mut self, surface: Option<WlSurface>) {
        if let Some(keyboard) = self.seat.get_keyboard() {
            keyboard.set_focus(self, surface, SERIAL_COUNTER.next_serial());
        }
    }

    /// Sends each window the configure its state changes call for, such as
    /// being active or no longer.
    fn send_pending_configures(&self) {
        for window in self.space.elements() {
            if let Some(toplevel) = window.toplevel()
                && initial_configure_sent(toplevel.wl_surface())
            {
                toplevel.send_pending_configure();
            }
        }
    }

    /// Moves the pointer's focus to the surface under it, as windows map and
    /// go under a pointer that stays still.
    pub(super) fn update_pointer_focus(&mut self) {
        let Some(pointer) = self.seat.get_pointer() else {
            return;
        };
        let location = pointer.current_location();
        let under = self.surface_under(location);
        let time = self.stamp(self.now());
        pointer.motion(
            self,
            under,
            &smithay::input::pointer::MotionEvent {
                location,
                serial: SERIAL_COUNTER.next_serial(),
                time,
            },
        );
        pointer.frame(self);
    }

    /// The surface under a point of the output, with its origin, above every
    /// other: popups over their windows, windows in their stacking order.
    pub(super) fn surface_under(
        &self,
        point: Point<f64, Logical>,
    ) -> Option<(WlSurface, Point<f64, Logical>)> {
        use smithay::desktop::WindowSurfaceType;
        self.space
            .element_under(point)
            .and_then(|(window, location)| {
                window
                    .surface_under(point - location.to_f64(), WindowSurfaceType::ALL)
                    .map(|(surface, origin)| (surface, (origin + location).to_f64()))
            })
    }

    /// The window a subsurface belongs to, if it is a mapped window's.
    fn window_of_subsurface(&self, surface: &WlSurface) -> Option<Window> {
        let mut root = surface.clone();
        while let Some(parent) = compositor::get_parent(&root) {
            root = parent;
        }
        if &root == surface {
            return None;
        }
        self.space
            .elements()
            .find(|window| window.toplevel().is_some_and(|t| t.wl_surface() == &root))
            .cloned()
    }

    /// Where a popup goes: where its positioner says, moved and flipped to
    /// stay on the output.
    fn unconstrain_popup(&self, popup: &PopupSurface) {
        let kind = PopupKind::Xdg(popup.clone());
        let Ok(root) = find_popup_root_surface(&kind) else {
            return;
        };
        let Some(window) = self
            .space
            .elements()
            .find(|window| window.toplevel().is_some_and(|t| t.wl_surface() == &root))
        else {
            return;
        };
        let Some(window_geometry) = self.space.element_geometry(window) else {
            return;
        };
        // The output, in the coordinates of the popup's parent's geometry.
        let mut target = self.output_geometry();
        target.loc -= get_popup_toplevel_coords(&kind);
        target.loc -= window_geometry.loc;
        popup.with_pending_state(|state| {
            state.geometry = state.positioner.get_unconstrained_geometry(target);
        });
    }

    /// The output's area.
    pub(super) fn output_geometry(&self) -> Rectangle<i32, Logical> {
        self.space
            .output_geometry(&self.output)
            .expect("the output is mapped from the start")
    }
}

/// A window's id, which it gets as it first maps.
pub fn window_id(window: &Window) -> Option<WindowId> {
    window.user_data().get::<WindowId>().copied()
}

/// A window's title and app id, as its client last set them.
pub fn title_and_app_id(window: &Window) -> (Option<String>, Option<String>) {
    let Some(toplevel) = window.toplevel() else {
        return (None, None);
    };
    with_states(toplevel.wl_surface(), |states| {
        states
            .data_map
            .get::<XdgToplevelSurfaceData>()
            .and_then(|data| data.lock().ok())
            .map(|data| (data.title.clone(), data.app_id.clone()))
            .unwrap_or_default()
    })
}

/// Whether a window is the active one, as the compositor last configured it.
pub fn is_active(window: &Window) -> bool {
    window.toplevel().is_some_and(|toplevel| {
        toplevel.with_pending_state(|state| state.states.contains(xdg_toplevel::State::Activated))
    })
}

/// Whether a surface has a buffer attached.
fn has_buffer(surface: &WlSurface) -> bool {
    with_states(surface, |states| {
        states
            .data_map
            .get::<smithay::backend::renderer::utils::RendererSurfaceStateUserData>()
            .is_some_and(|state| state.lock().is_ok_and(|state| state.buffer().is_some()))
    })
}

/// Whether a window's first configure has gone.
fn initial_configure_sent(surface: &WlSurface) -> bool {
    with_states(surface, |states| {
        states
            .data_map
            .get::<XdgToplevelSurfaceData>()
            .is_some_and(|data| data.lock().is_ok_and(|data| data.initial_configure_sent))
    })
}
