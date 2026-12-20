//! The compositor as a client sees it, with no GTK: a raw Wayland client on
//! one end of a socket pair, the compositor on the other, both driven in turn
//! on this thread, so each test is exact and quick. Recordings' tests drive
//! it too (`Harness`).

use std::collections::HashMap;
use std::fs::File;
use std::io::Write as _;
use std::os::fd::AsFd;
use std::os::unix::net::UnixStream;
use std::time::Duration;

use smithay::reexports::wayland_server::Display;
use smithay::utils::{Clock, Monotonic};
use wayland_client::protocol::{
    wl_buffer, wl_compositor, wl_data_device, wl_data_device_manager, wl_data_offer,
    wl_data_source, wl_keyboard, wl_pointer, wl_registry, wl_seat, wl_shm, wl_shm_pool,
    wl_subcompositor, wl_subsurface, wl_surface, wl_touch,
};
use wayland_client::{
    Connection, Dispatch, EventQueue, Proxy, QueueHandle, WEnum, delegate_noop, event_created_child,
};
use wayland_protocols::wp::cursor_shape::v1::client::{
    wp_cursor_shape_device_v1, wp_cursor_shape_manager_v1,
};
use wayland_protocols::wp::viewporter::client::{wp_viewport, wp_viewporter};
use wayland_protocols::xdg::shell::client::{
    xdg_popup, xdg_positioner, xdg_surface, xdg_toplevel, xdg_wm_base,
};

use super::{Area, Compositor, Held, WindowMode, capture, capture_sized};
use crate::protocol::{Pending, WindowId};

/// `rngtk_driven_v1`'s client side, as the host's generated code is.
#[allow(
    dead_code,
    non_camel_case_types,
    non_upper_case_globals,
    unused_imports,
    clippy::all,
    clippy::pedantic
)]
mod driven_client {
    use wayland_client;
    use wayland_client::protocol::*;

    pub mod __interfaces {
        use wayland_client::backend as wayland_backend;
        use wayland_client::protocol::__interfaces::*;
        wayland_scanner::generate_interfaces!("../gtk/host/protocols/rngtk-driven-v1.xml");
    }
    use self::__interfaces::*;

    wayland_scanner::generate_client_code!("../gtk/host/protocols/rngtk-driven-v1.xml");
}

use driven_client::rngtk_driven_v1::{self, RngtkDrivenV1};

/// What the client heard.
#[derive(Default)]
struct Events {
    globals: HashMap<String, (u32, u32)>,
    /// Each window's configures, in order: its size and states.
    configures: HashMap<u32, Vec<(i32, i32, Vec<xdg_toplevel::State>)>>,
    /// Each popup's configures: where it goes and its size.
    popup_configures: HashMap<u32, Vec<(i32, i32, i32, i32)>>,
    /// The surface with the keyboard's focus.
    keyboard_focus: Option<u32>,
    /// What the pointer, the keyboard and the touchscreen sent, in order, as
    /// text.
    input: Vec<String>,
    /// The seat's pointer, and the serial of its last enter.
    pointer: Option<wl_pointer::WlPointer>,
    pointer_enter_serial: Option<u32>,
    /// The serial of the last button event.
    last_button_serial: Option<u32>,
    /// The windows asked to close.
    closed: Vec<u32>,
    /// The times of the pointer's motions, in milliseconds.
    times: Vec<u32>,
    /// The settle events `rngtk_driven_v1` sent: serial and timeout.
    settles: Vec<(u32, u32)>,
}

/// The monotonic clock, now, which input times are on.
fn now() -> Duration {
    Clock::<Monotonic>::new().now().into()
}

/// The compositor and a client of it.
pub(crate) struct Harness {
    display: Display<Compositor>,
    pub(crate) compositor: Compositor,
    connection: Connection,
    queue: EventQueue<Events>,
    events: Events,
    /// The client's seat, whose pointer and keyboard it has.
    seat: Option<wl_seat::WlSeat>,
}

impl Harness {
    pub(crate) fn new(width: i32, height: i32, mode: WindowMode) -> Self {
        Self::scaled(width, height, 1, mode)
    }

    /// With an output of `width` by `height` logical pixels at `scale`.
    fn scaled(width: i32, height: i32, scale: i32, mode: WindowMode) -> Self {
        let display = Display::<Compositor>::new().unwrap();
        let compositor =
            Compositor::new(display.handle(), (width, height).into(), scale, mode).unwrap();
        let (server_end, client_end) = UnixStream::pair().unwrap();
        display
            .handle()
            .insert_client(server_end, super::new_client_state())
            .unwrap();
        let connection = Connection::from_socket(client_end).unwrap();
        let queue = connection.new_event_queue();
        let mut harness = Self {
            display,
            compositor,
            connection,
            queue,
            events: Events::default(),
            seat: None,
        };
        let handle = harness.queue.handle();
        harness.connection.display().get_registry(&handle, ());
        harness.pump();
        harness.seat = Some(harness.bind());
        harness.pump();
        harness
    }

    /// Lets each side handle what the other sent, until both are done, or
    /// the compositor has ended the client for a protocol error.
    pub(crate) fn pump(&mut self) {
        for _ in 0..8 {
            if self.connection.protocol_error().is_some() {
                return;
            }
            let _ = self.connection.flush();
            self.display.dispatch_clients(&mut self.compositor).unwrap();
            self.display.flush_clients().unwrap();
            if let Some(guard) = self.queue.prepare_read() {
                let _ = guard.read();
            }
            if let Err(error) = self.queue.dispatch_pending(&mut self.events) {
                assert!(
                    self.connection.protocol_error().is_some(),
                    "the client could not dispatch: {error}"
                );
            }
        }
    }

    fn handle(&self) -> QueueHandle<Events> {
        self.queue.handle()
    }

    /// Binds a global, at the version the compositor offers.
    fn bind<I: Proxy + 'static>(&self) -> I
    where
        Events: Dispatch<I, ()>,
    {
        let (name, version) = self.events.globals[I::interface().name];
        self.connection
            .display()
            .get_registry(&self.handle(), ())
            .bind::<I, (), Events>(name, version, &self.handle(), ())
    }

    /// A buffer of `width` by `height` pixels, each `pixel`, in ARGB8888.
    pub(crate) fn buffer(&self, width: i32, height: i32, pixel: u32) -> wl_buffer::WlBuffer {
        let shm: wl_shm::WlShm = self.bind();
        let fd = rustix::fs::memfd_create("buffer", rustix::fs::MemfdFlags::CLOEXEC).unwrap();
        let mut file = File::from(fd);
        let bytes: Vec<u8> = (0..width * height)
            .flat_map(|_| pixel.to_le_bytes())
            .collect();
        file.write_all(&bytes).unwrap();
        let pool = shm.create_pool(file.as_fd(), width * height * 4, &self.handle(), ());
        pool.create_buffer(
            0,
            width,
            height,
            width * 4,
            wl_shm::Format::Argb8888,
            &self.handle(),
            (),
        )
    }

    /// A window, with its surface, which has committed nothing yet.
    pub(crate) fn window(
        &self,
    ) -> (
        wl_surface::WlSurface,
        xdg_surface::XdgSurface,
        xdg_toplevel::XdgToplevel,
    ) {
        let compositor: wl_compositor::WlCompositor = self.bind();
        let wm_base: xdg_wm_base::XdgWmBase = self.bind();
        let surface = compositor.create_surface(&self.handle(), ());
        let xdg_surface = wm_base.get_xdg_surface(&surface, &self.handle(), ());
        let toplevel = xdg_surface.get_toplevel(&self.handle(), ());
        (surface, xdg_surface, toplevel)
    }

    /// Shows a window with a buffer of `width` by `height` pixels, each
    /// `pixel`, once its first configure has come.
    pub(crate) fn show(
        &mut self,
        surface: &wl_surface::WlSurface,
        width: i32,
        height: i32,
        pixel: u32,
    ) {
        surface.commit();
        self.pump();
        let buffer = self.buffer(width, height, pixel);
        surface.attach(Some(&buffer), 0, 0);
        surface.commit();
        self.pump();
    }

    fn configures(
        &self,
        toplevel: &xdg_toplevel::XdgToplevel,
    ) -> &[(i32, i32, Vec<xdg_toplevel::State>)] {
        &self.events.configures[&toplevel.id().protocol_id()]
    }

    /// Resizes the app's main window, as dragging its edge does.
    fn resize_main(&self, width: i32, height: i32) -> Result<(), String> {
        let window = self.compositor.main_window().ok_or("no main window")?;
        Compositor::resize_window(window, (width, height).into())
    }

    /// The id of the window whose surface `surface` is.
    fn id_of(&self, surface: &wl_surface::WlSurface) -> WindowId {
        self.compositor
            .windows()
            .into_iter()
            .find(|window| {
                window.toplevel().is_some_and(|toplevel| {
                    smithay::reexports::wayland_server::Resource::id(toplevel.wl_surface())
                        .protocol_id()
                        == surface.id().protocol_id()
                })
            })
            .and_then(super::window_id)
            .expect("the window is mapped")
    }

    /// Where a window is on the screen: its location in the space.
    fn location(&self, surface: &wl_surface::WlSurface) -> (i32, i32) {
        let window = self
            .compositor
            .space
            .elements()
            .find(|window| {
                window.toplevel().is_some_and(|toplevel| {
                    smithay::reexports::wayland_server::Resource::id(toplevel.wl_surface())
                        .protocol_id()
                        == surface.id().protocol_id()
                })
            })
            .expect("the window is mapped");
        let location = self.compositor.space.element_location(window).unwrap();
        (location.x, location.y)
    }
}

use xdg_toplevel::State::{Activated, Fullscreen};

#[test]
fn a_window_fills_the_output_then_is_activated() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    assert_eq!(
        harness.configures(&toplevel),
        [
            (800, 600, vec![Fullscreen]),
            (800, 600, vec![Fullscreen, Activated])
        ]
    );
    assert_eq!(
        harness.events.keyboard_focus,
        Some(surface.id().protocol_id())
    );
    assert_eq!(harness.location(&surface), (0, 0));
    assert!(harness.compositor.focused_main_window().is_some());
}

#[test]
fn a_window_that_fits_is_centered() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    assert_eq!(
        harness.configures(&toplevel),
        [(0, 0, vec![]), (0, 0, vec![Activated])]
    );
    assert_eq!(harness.location(&surface), (300, 250));
}

#[test]
fn a_window_is_centered_by_its_geometry_without_its_shadow() {
    for mode in [WindowMode::Windowed, WindowMode::Fullscreen] {
        let mut harness = Harness::new(800, 600, mode);
        let (parent, _parent_xdg_surface, parent_toplevel) = harness.window();
        harness.show(&parent, 800, 600, 0xff00_0000);
        // A dialog, which takes its own size in either mode, with a shadow
        // deeper below it than above, as GTK draws one.
        let (surface, xdg_surface, toplevel) = harness.window();
        toplevel.set_parent(Some(&parent_toplevel));
        xdg_surface.set_window_geometry(10, 5, 100, 80);
        harness.show(&surface, 120, 100, 0xff00_0000);
        assert_eq!(harness.location(&surface), (350, 260), "{mode:?}");
    }
}

#[test]
fn another_window_goes_beside_the_others_where_it_overlaps_none() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (first, _first_xdg_surface, first_toplevel) = harness.window();
    harness.show(&first, 300, 200, 0xff00_0000);
    assert_eq!(harness.location(&first), (250, 200));
    // Right of the first.
    let (second, _second_xdg_surface, _second_toplevel) = harness.window();
    harness.show(&second, 200, 100, 0xff00_0000);
    assert_eq!(harness.location(&second), (550, 200));
    // Too wide for either side, so below the first.
    let (third, _third_xdg_surface, _third_toplevel) = harness.window();
    harness.show(&third, 300, 100, 0xff00_0000);
    assert_eq!(harness.location(&third), (250, 400));
    // A dialog of the first, centered on it.
    let (dialog, _dialog_xdg_surface, dialog_toplevel) = harness.window();
    dialog_toplevel.set_parent(Some(&first_toplevel));
    harness.show(&dialog, 100, 50, 0xff00_0000);
    assert_eq!(harness.location(&dialog), (350, 275));
    // Fitting nowhere, centered.
    let (last, _last_xdg_surface, _last_toplevel) = harness.window();
    harness.show(&last, 800, 300, 0xff00_0000);
    assert_eq!(harness.location(&last), (0, 150));
}

#[test]
fn a_window_larger_than_the_output_goes_at_its_corner() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 1000, 500, 0xff00_0000);
    // Too wide, so at the left edge; it fits in height, so centered.
    assert_eq!(harness.location(&surface), (0, 50));
}

#[test]
fn a_dialog_takes_its_own_size_and_gives_the_focus_back() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (parent, _parent_xdg, parent_toplevel) = harness.window();
    harness.show(&parent, 800, 600, 0xff00_0000);
    let (dialog, _dialog_xdg, dialog_toplevel) = harness.window();
    dialog_toplevel.set_parent(Some(&parent_toplevel));
    harness.show(&dialog, 200, 100, 0xff00_0000);

    assert_eq!(
        harness.configures(&dialog_toplevel),
        [(0, 0, vec![]), (0, 0, vec![Activated])]
    );
    assert_eq!(harness.location(&dialog), (300, 250));
    assert_eq!(
        harness.events.keyboard_focus,
        Some(dialog.id().protocol_id())
    );
    assert_eq!(
        harness.configures(&parent_toplevel).last(),
        Some(&(800, 600, vec![Fullscreen]))
    );

    dialog_toplevel.destroy();
    harness.pump();
    assert_eq!(
        harness.events.keyboard_focus,
        Some(parent.id().protocol_id())
    );
    assert_eq!(
        harness.configures(&parent_toplevel).last(),
        Some(&(800, 600, vec![Fullscreen, Activated]))
    );
    // The app's main window is the parent still.
    assert!(harness.compositor.focused_main_window().is_some());
}

#[test]
fn windows_are_numbered_as_they_show_and_the_main_window_moves_on() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (first, _first_xdg, first_toplevel) = harness.window();
    harness.show(&first, 200, 100, 0xff00_0000);
    let (second, _second_xdg, _second_toplevel) = harness.window();
    harness.show(&second, 300, 100, 0xff00_0000);
    assert_eq!(harness.id_of(&first), WindowId(1));
    assert_eq!(harness.id_of(&second), WindowId(2));
    let main = |harness: &Harness| harness.compositor.main_window().and_then(super::window_id);
    assert_eq!(main(&harness), Some(WindowId(1)));

    // Once the first goes, the second is the main window, and the next to
    // show gets a new id.
    first_toplevel.destroy();
    harness.pump();
    assert_eq!(main(&harness), Some(WindowId(2)));
    assert!(harness.compositor.window(WindowId(1)).is_none());
    let (third, _third_xdg, _third_toplevel) = harness.window();
    harness.show(&third, 100, 100, 0xff00_0000);
    assert_eq!(harness.id_of(&third), WindowId(3));
    assert_eq!(main(&harness), Some(WindowId(2)));
}

#[test]
fn a_window_the_client_unmaps_keeps_its_id() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    surface.attach(None, 0, 0);
    surface.commit();
    harness.pump();
    assert_eq!(harness.compositor.windows().len(), 0);
    harness.show(&surface, 200, 100, 0xff00_0000);
    assert_eq!(harness.id_of(&surface), WindowId(1));
}

#[test]
fn a_dialog_is_addressed_by_its_id() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (parent, _parent_xdg, parent_toplevel) = harness.window();
    parent_toplevel.set_title("Main".to_owned());
    parent_toplevel.set_app_id("org.example.App".to_owned());
    harness.show(&parent, 400, 300, 0xff00_0000);
    let (dialog, _dialog_xdg, dialog_toplevel) = harness.window();
    dialog_toplevel.set_parent(Some(&parent_toplevel));
    harness.show(&dialog, 200, 100, 0xffff_ffff);

    let compositor = &harness.compositor;
    let window = compositor.window(WindowId(2)).unwrap();
    assert_eq!(compositor.parent_id(window), Some(WindowId(1)));
    assert!(super::is_active(window));
    let main = compositor.main_window().unwrap();
    assert_eq!(super::window_id(main), Some(WindowId(1)));
    assert_eq!(
        super::title_and_app_id(main),
        (Some("Main".to_owned()), Some("org.example.App".to_owned()))
    );
    assert!(!super::is_active(main));

    // Its screenshot is its own geometry, and it resizes on its own.
    let image = capture(compositor, Area::Window(window)).unwrap();
    assert_eq!((image.width, image.height), (200, 100));
    assert!(image.pixels.iter().all(|&pixel| pixel == 0xffff_ffff));
    Compositor::resize_window(window, (250, 150).into()).unwrap();
    harness.pump();
    assert_eq!(
        harness.configures(&dialog_toplevel).last(),
        Some(&(250, 150, vec![Activated]))
    );
}

#[test]
fn a_popup_flips_to_stay_on_the_output() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (parent, parent_xdg, _toplevel) = harness.window();
    harness.show(&parent, 800, 600, 0xff00_0000);

    let wm_base: xdg_wm_base::XdgWmBase = harness.bind();
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let positioner = wm_base.create_positioner(&harness.handle(), ());
    positioner.set_size(100, 50);
    positioner.set_anchor_rect(790, 10, 1, 1);
    positioner.set_anchor(xdg_positioner::Anchor::BottomRight);
    positioner.set_gravity(xdg_positioner::Gravity::BottomRight);
    positioner.set_constraint_adjustment(xdg_positioner::ConstraintAdjustment::FlipX);
    let surface = compositor.create_surface(&harness.handle(), ());
    let popup_xdg = wm_base.get_xdg_surface(&surface, &harness.handle(), ());
    let popup = popup_xdg.get_popup(Some(&parent_xdg), &positioner, &harness.handle(), ());
    surface.commit();
    harness.pump();

    // Right of the anchor it would leave the output, so it opens left of it.
    assert_eq!(
        harness.events.popup_configures[&popup.id().protocol_id()],
        [(690, 11, 100, 50)]
    );
}

#[test]
fn screenshots_composite_buffers_exactly() {
    let mut harness = Harness::new(4, 4, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 4, 4, 0xffff_0000);

    // Half-transparent black, 2 by 2, over the window's middle.
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let subcompositor: wl_subcompositor::WlSubcompositor = harness.bind();
    let child = compositor.create_surface(&harness.handle(), ());
    let subsurface = subcompositor.get_subsurface(&child, &surface, &harness.handle(), ());
    subsurface.set_position(1, 1);
    let buffer = harness.buffer(2, 2, 0x7f00_0000);
    child.attach(Some(&buffer), 0, 0);
    child.commit();
    surface.commit();
    harness.pump();

    let window = harness.compositor.main_window().unwrap();
    let image = capture(&harness.compositor, Area::Window(window)).unwrap();
    let red = 0xffff_0000;
    // Red under half-transparent black: 255 * 128 / 255, rounded, is 128.
    let shaded = 0xff80_0000;
    assert_eq!(
        image.pixels,
        [
            red, red, red, red, //
            red, shaded, shaded, red, //
            red, shaded, shaded, red, //
            red, red, red, red,
        ]
    );
}

#[test]
fn screenshots_at_scale_2_have_two_pixels_for_each_logical_one() {
    let mut harness = Harness::scaled(2, 2, 2, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    // As GTK draws: a buffer at scale 1, which a viewport shows at the
    // surface's logical size.
    let viewporter: wp_viewporter::WpViewporter = harness.bind();
    let viewport = viewporter.get_viewport(&surface, &harness.handle(), ());
    viewport.set_destination(2, 2);
    harness.show(&surface, 4, 4, 0xffff_0000);

    // Black, one logical pixel, at the window's logical (1, 1), at the
    // buffer's own scale.
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let subcompositor: wl_subcompositor::WlSubcompositor = harness.bind();
    let child = compositor.create_surface(&harness.handle(), ());
    let subsurface = subcompositor.get_subsurface(&child, &surface, &harness.handle(), ());
    subsurface.set_position(1, 1);
    child.set_buffer_scale(2);
    let buffer = harness.buffer(2, 2, 0xff00_0000);
    child.attach(Some(&buffer), 0, 0);
    child.commit();
    surface.commit();
    harness.pump();

    let window = harness.compositor.main_window().unwrap();
    let image = capture(&harness.compositor, Area::Window(window)).unwrap();
    let (red, black) = (0xffff_0000, 0xff00_0000);
    assert_eq!((image.width, image.height), (4, 4));
    assert_eq!(
        image.pixels,
        [
            red, red, red, red, //
            red, red, red, red, //
            red, red, black, black, //
            red, red, black, black,
        ]
    );
}

#[test]
fn a_buffer_at_another_scale_than_the_outputs_is_refused() {
    let mut harness = Harness::scaled(2, 2, 2, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 2, 2, 0xffff_0000);

    let window = harness.compositor.main_window().unwrap();
    assert!(matches!(
        capture(&harness.compositor, Area::Window(window)),
        Err(super::CaptureError::Unsupported(_))
    ));
}

#[test]
fn a_windows_screenshot_shows_its_dialogs_but_not_other_windows() {
    let mut harness = Harness::new(4, 4, WindowMode::Fullscreen);
    let (main, _main_xdg_surface, main_toplevel) = harness.window();
    harness.show(&main, 4, 4, 0xffff_0000);
    // Another window, which fills the output over it, and the main window's
    // dialog, 2 by 2 in its middle.
    let (other, _other_xdg_surface, _other_toplevel) = harness.window();
    harness.show(&other, 4, 4, 0xff00_ff00);
    let (dialog, _dialog_xdg_surface, dialog_toplevel) = harness.window();
    dialog_toplevel.set_parent(Some(&main_toplevel));
    harness.show(&dialog, 2, 2, 0xff00_00ff);

    let window = harness.compositor.main_window().unwrap();
    let image = capture(&harness.compositor, Area::Window(window)).unwrap();
    let (red, blue) = (0xffff_0000, 0xff00_00ff);
    assert_eq!(
        image.pixels,
        [
            red, red, red, red, //
            red, blue, blue, red, //
            red, blue, blue, red, //
            red, red, red, red,
        ]
    );
}

#[test]
fn screenshots_show_popups_where_their_positioners_put_them() {
    // A window with a margin around its geometry, as GTK's shadow is, which
    // its screenshot leaves out.
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (parent, parent_xdg, _toplevel) = harness.window();
    parent_xdg.set_window_geometry(10, 10, 20, 20);
    harness.show(&parent, 40, 40, 0xff00_0000);

    // A popup at (2, 2) in the window's geometry, with a margin of its own.
    let wm_base: xdg_wm_base::XdgWmBase = harness.bind();
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let positioner = wm_base.create_positioner(&harness.handle(), ());
    positioner.set_size(4, 4);
    positioner.set_anchor_rect(2, 2, 1, 1);
    positioner.set_anchor(xdg_positioner::Anchor::TopLeft);
    positioner.set_gravity(xdg_positioner::Gravity::BottomRight);
    let surface = compositor.create_surface(&harness.handle(), ());
    let popup_xdg = wm_base.get_xdg_surface(&surface, &harness.handle(), ());
    let _popup = popup_xdg.get_popup(Some(&parent_xdg), &positioner, &harness.handle(), ());
    popup_xdg.set_window_geometry(1, 1, 4, 4);
    harness.show(&surface, 6, 6, 0xffff_0000);

    let window = harness.compositor.main_window().unwrap();
    let image = capture(&harness.compositor, Area::Window(window)).unwrap();
    let pixel = |x: usize, y: usize| image.pixels[y * image.width + x];
    // Its geometry from (2, 2) to (6, 6), its margin around it.
    assert_eq!(pixel(2, 2), 0xffff_0000);
    assert_eq!(pixel(5, 5), 0xffff_0000);
    assert_eq!(pixel(1, 1), 0xffff_0000);
    assert_eq!(pixel(6, 6), 0xffff_0000);
    assert_eq!(pixel(0, 0), 0xff00_0000);
    assert_eq!(pixel(7, 7), 0xff00_0000);
}

impl Dispatch<wl_registry::WlRegistry, ()> for Events {
    fn event(
        events: &mut Self,
        _: &wl_registry::WlRegistry,
        event: wl_registry::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let wl_registry::Event::Global {
            name,
            interface,
            version,
        } = event
        {
            events.globals.insert(interface, (name, version));
        }
    }
}

impl Dispatch<xdg_wm_base::XdgWmBase, ()> for Events {
    fn event(
        _: &mut Self,
        wm_base: &xdg_wm_base::XdgWmBase,
        event: xdg_wm_base::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_wm_base::Event::Ping { serial } = event {
            wm_base.pong(serial);
        }
    }
}

impl Dispatch<xdg_surface::XdgSurface, ()> for Events {
    fn event(
        _: &mut Self,
        surface: &xdg_surface::XdgSurface,
        event: xdg_surface::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_surface::Event::Configure { serial } = event {
            surface.ack_configure(serial);
        }
    }
}

impl Dispatch<xdg_toplevel::XdgToplevel, ()> for Events {
    fn event(
        events: &mut Self,
        toplevel: &xdg_toplevel::XdgToplevel,
        event: xdg_toplevel::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_toplevel::Event::Close = event {
            events.closed.push(toplevel.id().protocol_id());
        }
        if let xdg_toplevel::Event::Configure {
            width,
            height,
            states,
        } = event
        {
            let states = states
                .as_chunks::<4>()
                .0
                .iter()
                .filter_map(|state| {
                    let value = u32::from_ne_bytes(*state);
                    match WEnum::<xdg_toplevel::State>::from(value) {
                        WEnum::Value(state) => Some(state),
                        WEnum::Unknown(_) => None,
                    }
                })
                .collect();
            events
                .configures
                .entry(toplevel.id().protocol_id())
                .or_default()
                .push((width, height, states));
        }
    }
}

impl Dispatch<xdg_popup::XdgPopup, ()> for Events {
    fn event(
        events: &mut Self,
        popup: &xdg_popup::XdgPopup,
        event: xdg_popup::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_popup::Event::Configure {
            x,
            y,
            width,
            height,
        } = event
        {
            events
                .popup_configures
                .entry(popup.id().protocol_id())
                .or_default()
                .push((x, y, width, height));
        }
    }
}

impl Dispatch<wl_seat::WlSeat, ()> for Events {
    fn event(
        events: &mut Self,
        seat: &wl_seat::WlSeat,
        event: wl_seat::Event,
        (): &(),
        _: &Connection,
        handle: &QueueHandle<Self>,
    ) {
        if let wl_seat::Event::Capabilities {
            capabilities: WEnum::Value(capabilities),
        } = event
        {
            if capabilities.contains(wl_seat::Capability::Keyboard) {
                seat.get_keyboard(handle, ());
            }
            if capabilities.contains(wl_seat::Capability::Pointer) {
                events.pointer = Some(seat.get_pointer(handle, ()));
            }
            if capabilities.contains(wl_seat::Capability::Touch) {
                seat.get_touch(handle, ());
            }
        }
    }
}

impl Dispatch<wl_keyboard::WlKeyboard, ()> for Events {
    fn event(
        events: &mut Self,
        _: &wl_keyboard::WlKeyboard,
        event: wl_keyboard::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        match event {
            wl_keyboard::Event::Enter { surface, .. } => {
                events.keyboard_focus = Some(surface.id().protocol_id());
            }
            wl_keyboard::Event::Leave { .. } => events.keyboard_focus = None,
            wl_keyboard::Event::Key {
                key,
                state: WEnum::Value(state),
                ..
            } => events.input.push(format!("key {key} {state:?}")),
            _ => {}
        }
    }
}

impl Dispatch<wl_pointer::WlPointer, ()> for Events {
    fn event(
        events: &mut Self,
        _: &wl_pointer::WlPointer,
        event: wl_pointer::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        let text = match event {
            wl_pointer::Event::Enter {
                serial,
                surface_x,
                surface_y,
                ..
            } => {
                events.pointer_enter_serial = Some(serial);
                format!("enter {surface_x} {surface_y}")
            }
            wl_pointer::Event::Leave { .. } => "leave".to_owned(),
            wl_pointer::Event::Motion {
                time,
                surface_x,
                surface_y,
            } => {
                events.times.push(time);
                format!("motion {surface_x} {surface_y}")
            }
            wl_pointer::Event::Button {
                serial,
                button,
                state: WEnum::Value(state),
                ..
            } => {
                events.last_button_serial = Some(serial);
                format!("button {button:#x} {state:?}")
            }
            wl_pointer::Event::Axis {
                axis: WEnum::Value(axis),
                value,
                ..
            } => format!("axis {axis:?} {value}"),
            wl_pointer::Event::AxisValue120 {
                axis: WEnum::Value(axis),
                value120,
            } => format!("axis_value120 {axis:?} {value120}"),
            wl_pointer::Event::AxisSource {
                axis_source: WEnum::Value(source),
            } => format!("axis_source {source:?}"),
            _ => return,
        };
        events.input.push(text);
    }
}

impl Dispatch<wl_touch::WlTouch, ()> for Events {
    fn event(
        events: &mut Self,
        _: &wl_touch::WlTouch,
        event: wl_touch::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        let text = match event {
            wl_touch::Event::Down { id, x, y, .. } => format!("touch down {id} {x} {y}"),
            wl_touch::Event::Motion { id, x, y, .. } => format!("touch motion {id} {x} {y}"),
            wl_touch::Event::Up { id, .. } => format!("touch up {id}"),
            _ => return,
        };
        events.input.push(text);
    }
}

impl Dispatch<RngtkDrivenV1, ()> for Events {
    fn event(
        events: &mut Self,
        _: &RngtkDrivenV1,
        event: rngtk_driven_v1::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        let rngtk_driven_v1::Event::Settle { serial, timeout } = event;
        events.settles.push((serial, timeout));
    }
}

#[test]
fn an_app_that_binds_rngtk_driven_says_when_it_is_ready() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    assert!(!harness.compositor.driven.is_bound());
    let driven: RngtkDrivenV1 = harness.bind();
    harness.pump();
    assert!(harness.compositor.driven.is_bound());
    assert!(!harness.compositor.driven.ready);

    driven.ready();
    harness.pump();
    assert!(harness.compositor.driven.ready);

    driven.destroy();
    harness.pump();
    assert!(!harness.compositor.driven.is_bound());
}

#[test]
fn the_app_answers_settle_with_what_it_still_waits_for() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let driven: RngtkDrivenV1 = harness.bind();
    harness.pump();

    harness.compositor.driven.ask_settle(1750);
    harness.pump();
    let &[(serial, timeout)] = harness.events.settles.as_slice() else {
        panic!("one settle: {:?}", harness.events.settles);
    };
    assert_eq!(timeout, 1750);
    assert_eq!(harness.compositor.driven.settled, None);

    // An answer to an earlier settle is no answer.
    driven.settled(serial.wrapping_sub(1), rngtk_driven_v1::Pending::empty());
    harness.pump();
    assert_eq!(harness.compositor.driven.settled, None);

    driven.settled(
        serial,
        rngtk_driven_v1::Pending::Images | rngtk_driven_v1::Pending::Network,
    );
    harness.pump();
    assert_eq!(
        harness.compositor.driven.settled,
        Some(vec![Pending::Images, Pending::Network])
    );
}

delegate_noop!(Events: ignore wl_compositor::WlCompositor);
delegate_noop!(Events: ignore wl_data_device_manager::WlDataDeviceManager);
delegate_noop!(Events: ignore wl_data_offer::WlDataOffer);
delegate_noop!(Events: ignore wp_cursor_shape_manager_v1::WpCursorShapeManagerV1);
delegate_noop!(Events: ignore wp_cursor_shape_device_v1::WpCursorShapeDeviceV1);
delegate_noop!(Events: ignore wl_surface::WlSurface);
delegate_noop!(Events: ignore wl_subcompositor::WlSubcompositor);
delegate_noop!(Events: ignore wl_subsurface::WlSubsurface);
delegate_noop!(Events: ignore wl_shm::WlShm);
delegate_noop!(Events: ignore wl_shm_pool::WlShmPool);
delegate_noop!(Events: ignore wl_buffer::WlBuffer);
delegate_noop!(Events: ignore xdg_positioner::XdgPositioner);
delegate_noop!(Events: ignore wp_viewporter::WpViewporter);
delegate_noop!(Events: ignore wp_viewport::WpViewport);

/// Linux's codes for the left button and the A key.
const BTN_LEFT: u32 = 0x110;
const KEY_A: u32 = 30;

#[test]
fn the_pointer_moves_and_clicks_on_the_surface_under_it() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    harness.events.input.clear();

    // The window is at (300, 250).
    harness
        .compositor
        .pointer_move((310.0, 270.0).into(), now());
    harness.compositor.pointer_button(BTN_LEFT, true, now());
    harness.compositor.pointer_button(BTN_LEFT, false, now());
    harness.compositor.pointer_move((10.0, 10.0).into(), now());
    harness.pump();
    assert_eq!(
        harness.events.input,
        [
            "enter 10 20",
            "button 0x110 Pressed",
            "button 0x110 Released",
            "leave"
        ]
    );
}

#[test]
fn a_wheel_click_is_one_step() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    harness
        .compositor
        .pointer_move((100.0, 100.0).into(), now());
    harness.pump();
    harness.events.input.clear();

    harness.compositor.wheel(0, 2, now());
    harness.pump();
    assert_eq!(
        harness.events.input,
        [
            "axis_source Wheel",
            "axis_value120 VerticalScroll 240",
            "axis VerticalScroll 30"
        ]
    );
}

#[test]
fn the_wheel_turns_on_both_axes_in_one_frame() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    harness
        .compositor
        .pointer_move((100.0, 100.0).into(), now());
    harness.pump();
    harness.events.input.clear();

    harness.compositor.wheel(-1, 3, now());
    harness.pump();
    assert_eq!(
        harness.events.input,
        [
            "axis_source Wheel",
            "axis_value120 HorizontalScroll -120",
            "axis_value120 VerticalScroll 360",
            "axis HorizontalScroll -15",
            "axis VerticalScroll 45",
        ]
    );
}

#[test]
fn a_drag_presses_moves_at_each_refresh_and_releases() {
    use crate::actions::{Input, Timed};
    use crate::gestures::drag;
    use crate::protocol::{MouseButton, Point};

    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    harness.compositor.pointer_move((0.0, 0.0).into(), now());
    harness.pump();
    harness.events.input.clear();
    harness.events.times.clear();

    let inputs = drag(
        Point { x: 100, y: 100 },
        Point { x: 200, y: 100 },
        Duration::from_millis(100),
        MouseButton::Left,
    );
    let start = harness.compositor.now();
    for Timed { at, input } in inputs {
        let time = start + at;
        match input {
            Input::Move { x, y } => harness
                .compositor
                .pointer_move((f64::from(x), f64::from(y)).into(), time),
            Input::Button { pressed, .. } => {
                harness.compositor.pointer_button(BTN_LEFT, pressed, time);
            }
            input => panic!("a drag is no {input:?}"),
        }
    }
    harness.pump();

    // 100 ms is six refreshes: a move at each, 100 / 6 px apart.
    assert_eq!(
        harness.events.input,
        [
            "motion 100 100",
            "button 0x110 Pressed",
            "motion 117 100",
            "motion 133 100",
            "motion 150 100",
            "motion 167 100",
            "motion 183 100",
            "motion 200 100",
            "button 0x110 Released",
        ]
    );
    let start_ms = u32::try_from(start.as_millis()).unwrap();
    let offsets: Vec<u32> = harness
        .events
        .times
        .iter()
        .map(|time| time - start_ms)
        .collect();
    // Each 16 or 17 ms after the last, as the milliseconds round.
    assert_eq!(offsets.len(), 7);
    assert_eq!(offsets[0], 0);
    assert!(
        offsets
            .windows(2)
            .all(|pair| (16..=17).contains(&(pair[1] - pair[0]))),
        "{offsets:?}"
    );
    assert_eq!(offsets[6], 100);
}

#[test]
fn events_carry_the_times_they_are_meant_for_and_never_go_back() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    harness
        .compositor
        .pointer_move((100.0, 100.0).into(), now());
    harness.pump();
    harness.events.times.clear();

    let start = harness.compositor.now() + Duration::from_secs(1);
    harness
        .compositor
        .pointer_move((110.0, 100.0).into(), start);
    harness
        .compositor
        .pointer_move((120.0, 100.0).into(), start + Duration::from_millis(17));
    // Meant for before the last, it goes at the last's time.
    harness
        .compositor
        .pointer_move((130.0, 100.0).into(), start + Duration::from_millis(5));
    harness.pump();
    let start_ms = u32::try_from(start.as_millis()).unwrap();
    assert_eq!(
        harness.events.times,
        [start_ms, start_ms + 17, start_ms + 17]
    );
}

#[test]
fn keys_go_to_the_focused_surface() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    harness.events.input.clear();

    let a = smithay::input::keyboard::Keycode::new(KEY_A + 8);
    harness.compositor.key(a, true, now());
    harness.compositor.key(a, false, now());
    harness.pump();
    assert_eq!(harness.events.input, ["key 30 Pressed", "key 30 Released"]);
}

#[test]
fn fingers_touch_the_surface_under_them() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    harness.events.input.clear();

    harness
        .compositor
        .touch_down(0, (310.0, 260.0).into(), now());
    harness
        .compositor
        .touch_down(1, (320.0, 270.0).into(), now());
    harness
        .compositor
        .touch_move(1, (330.0, 280.0).into(), now());
    harness.compositor.touch_up(0, now());
    harness.compositor.touch_up(1, now());
    harness.pump();
    assert_eq!(
        harness.events.input,
        [
            "touch down 0 10 10",
            "touch down 1 20 20",
            "touch motion 1 30 30",
            "touch up 0",
            "touch up 1",
        ]
    );
}

#[test]
fn input_left_pressed_is_released() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    harness
        .compositor
        .pointer_move((100.0, 100.0).into(), now());
    harness.compositor.pointer_button(BTN_LEFT, true, now());
    harness.compositor.key(
        smithay::input::keyboard::Keycode::new(KEY_A + 8),
        true,
        now(),
    );
    harness.pump();
    harness.events.input.clear();

    harness.compositor.release_all();
    harness.pump();
    assert_eq!(
        harness.events.input,
        ["button 0x110 Released", "key 30 Released"]
    );
}

#[test]
fn a_window_resizes_within_its_limits() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, toplevel) = harness.window();
    toplevel.set_min_size(150, 100);
    harness.show(&surface, 200, 100, 0xff00_0000);

    harness.resize_main(400, 300).unwrap();
    harness.resize_main(50, 50).unwrap();
    harness.pump();
    let configures = harness.configures(&toplevel);
    assert_eq!(
        configures[configures.len() - 2..],
        [(400, 300, vec![Activated]), (150, 100, vec![Activated])]
    );
}

#[test]
fn a_configure_awaits_its_ack_until_the_client_sends_it() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    assert!(!harness.compositor.awaits_configure_ack());

    // Sent, and not yet read by the client, which acknowledges each.
    harness.resize_main(300, 200).unwrap();
    assert!(harness.compositor.awaits_configure_ack());
    harness.pump();
    assert!(!harness.compositor.awaits_configure_ack());
}

#[test]
fn the_compositor_knows_when_a_surface_last_committed() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    let shown = harness.compositor.last_commit;
    assert!(shown > Duration::ZERO);

    std::thread::sleep(Duration::from_millis(2));
    surface.commit();
    harness.pump();
    assert!(harness.compositor.last_commit > shown);
}

#[test]
fn what_shows_changes_when_a_surface_commits_or_a_window_goes() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, xdg_surface, toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    let shown = harness.compositor.last_change;
    assert!(shown >= harness.compositor.last_commit);

    std::thread::sleep(Duration::from_millis(2));
    toplevel.destroy();
    xdg_surface.destroy();
    harness.pump();
    assert!(harness.compositor.last_change > shown);
    assert!(harness.compositor.frame_clock.is_requested());
}

#[test]
fn a_sized_capture_keeps_its_size_from_the_window_s_corner() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 2, 2, 0xffff_0000);

    let window = harness.compositor.main_window().unwrap();
    // On an earlier image's memory, which it clears.
    let earlier = vec![0xff12_3456; 100];
    let image = capture_sized(
        &harness.compositor,
        Area::Window(window),
        (3, 1).into(),
        earlier,
    )
    .unwrap();
    assert_eq!((image.width, image.height), (3, 1));
    assert_eq!(image.pixels, [0xffff_0000, 0xffff_0000, 0]);
}

#[test]
fn a_window_that_fills_the_screen_does_not_resize() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    assert!(harness.resize_main(400, 300).is_err());
}

#[test]
fn a_press_on_a_window_activates_it() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (first, _first_xdg, first_toplevel) = harness.window();
    harness.show(&first, 800, 600, 0xff00_0000);
    let (second, _second_xdg, _second_toplevel) = harness.window();
    harness.show(&second, 100, 100, 0xff00_0000);
    assert_eq!(
        harness.events.keyboard_focus,
        Some(second.id().protocol_id())
    );

    // The first fills the screen, and the second is at (350, 250).
    harness.compositor.pointer_move((10.0, 10.0).into(), now());
    harness.compositor.pointer_button(BTN_LEFT, true, now());
    harness.pump();
    assert_eq!(
        harness.events.keyboard_focus,
        Some(first.id().protocol_id())
    );
    assert_eq!(
        harness.configures(&first_toplevel).last(),
        Some(&(0, 0, vec![Activated]))
    );
}

#[test]
fn the_cursor_is_the_one_the_surface_under_the_pointer_set() {
    let mut harness = Harness::new(800, 600, WindowMode::Windowed);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 200, 100, 0xff00_0000);
    // The pointer, at the screen's corner, is over no surface.
    assert_eq!(harness.compositor.cursor_name(), None);

    // Over the window, at (300, 250), which set no cursor of its own.
    harness
        .compositor
        .pointer_move((310.0, 260.0).into(), now());
    harness.pump();
    assert_eq!(harness.compositor.cursor_name().as_deref(), Some("default"));
    let enter = harness
        .events
        .pointer_enter_serial
        .expect("the pointer entered the surface");
    let manager: wp_cursor_shape_manager_v1::WpCursorShapeManagerV1 = harness.bind();
    let pointer = harness
        .events
        .pointer
        .clone()
        .expect("the seat has a pointer");
    let device = manager.get_pointer(&pointer, &harness.handle(), ());
    device.set_shape(enter, wp_cursor_shape_device_v1::Shape::Pointer);
    harness.pump();
    assert_eq!(harness.compositor.cursor_name().as_deref(), Some("pointer"));
}

#[test]
fn the_focus_goes_back_to_the_window_when_its_grabbing_popup_goes() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (window, window_xdg, _toplevel) = harness.window();
    harness.show(&window, 800, 600, 0xff00_0000);
    harness
        .compositor
        .pointer_move((100.0, 100.0).into(), now());
    harness.compositor.pointer_button(BTN_LEFT, true, now());
    harness.pump();
    let press = harness
        .events
        .last_button_serial
        .expect("the window got the press");

    // A menu, which grabs the seat, opened by the press.
    let wm_base: xdg_wm_base::XdgWmBase = harness.bind();
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let positioner = wm_base.create_positioner(&harness.handle(), ());
    positioner.set_size(100, 50);
    positioner.set_anchor_rect(100, 100, 1, 1);
    let menu = compositor.create_surface(&harness.handle(), ());
    let menu_xdg = wm_base.get_xdg_surface(&menu, &harness.handle(), ());
    let popup = menu_xdg.get_popup(Some(&window_xdg), &positioner, &harness.handle(), ());
    popup.grab(harness.seat.as_ref().unwrap(), press);
    harness.show(&menu, 100, 50, 0xff00_0000);
    assert_eq!(harness.events.keyboard_focus, Some(menu.id().protocol_id()));

    popup.destroy();
    menu_xdg.destroy();
    harness.pump();
    assert_eq!(
        harness.events.keyboard_focus,
        Some(window.id().protocol_id())
    );
}

#[test]
fn the_pointer_moves_on_the_window_once_its_popup_goes() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (window, window_xdg, _toplevel) = harness.window();
    harness.show(&window, 800, 600, 0xff00_0000);
    harness
        .compositor
        .pointer_move((100.0, 100.0).into(), now());
    harness.compositor.pointer_button(BTN_LEFT, true, now());
    harness.pump();
    let press = harness
        .events
        .last_button_serial
        .expect("the window got the press");
    harness.compositor.pointer_button(BTN_LEFT, false, now());

    let wm_base: xdg_wm_base::XdgWmBase = harness.bind();
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let positioner = wm_base.create_positioner(&harness.handle(), ());
    positioner.set_size(100, 50);
    positioner.set_anchor_rect(100, 100, 1, 1);
    let menu = compositor.create_surface(&harness.handle(), ());
    let menu_xdg = wm_base.get_xdg_surface(&menu, &harness.handle(), ());
    let popup = menu_xdg.get_popup(Some(&window_xdg), &positioner, &harness.handle(), ());
    popup.grab(harness.seat.as_ref().unwrap(), press);
    harness.show(&menu, 100, 50, 0xff00_0000);
    popup.destroy();
    menu_xdg.destroy();
    harness.pump();
    harness.events.input.clear();

    // The first move after the menu went reaches the window.
    harness
        .compositor
        .pointer_move((300.0, 300.0).into(), now());
    harness.pump();
    assert_eq!(harness.events.input, ["motion 300 300"]);
}

#[test]
fn closing_asks_every_window_to_close() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (window, _window_xdg, toplevel) = harness.window();
    harness.show(&window, 800, 600, 0xff00_0000);
    // A window that hasn't shown yet, too.
    let (_dialog, _dialog_xdg, dialog_toplevel) = harness.window();
    harness.pump();

    harness.compositor.close_windows();
    harness.pump();
    assert_eq!(
        harness.events.closed,
        [
            toplevel.id().protocol_id(),
            dialog_toplevel.id().protocol_id()
        ]
    );
}

impl Dispatch<wl_data_device::WlDataDevice, ()> for Events {
    fn event(
        _: &mut Self,
        _: &wl_data_device::WlDataDevice,
        _: wl_data_device::Event,
        (): &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
    }

    event_created_child!(Events, wl_data_device::WlDataDevice, [
        wl_data_device::EVT_DATA_OFFER_OPCODE => (wl_data_offer::WlDataOffer, ()),
    ]);
}

/// A data source that writes its text, whatever type is asked for.
impl Dispatch<wl_data_source::WlDataSource, &'static str> for Events {
    fn event(
        _: &mut Self,
        _: &wl_data_source::WlDataSource,
        event: wl_data_source::Event,
        text: &&'static str,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let wl_data_source::Event::Send { fd, .. } = event {
            File::from(fd).write_all(text.as_bytes()).unwrap();
        }
    }
}

impl Harness {
    /// Copies `text`, offered as `types`, as an app does, from a window that
    /// has the keyboard's focus.
    fn copy_from_client(
        &mut self,
        types: &[&str],
        text: &'static str,
    ) -> wl_data_source::WlDataSource {
        let manager: wl_data_device_manager::WlDataDeviceManager = self.bind();
        let device = manager.get_data_device(self.seat.as_ref().unwrap(), &self.handle(), ());
        let source = manager.create_data_source(&self.handle(), text);
        for mime_type in types {
            source.offer((*mime_type).to_owned());
        }
        device.set_selection(Some(&source), 0);
        self.pump();
        source
    }

    /// What the clipboard holds: who copied it, its types, and its text,
    /// which the client writes as the harness pumps.
    fn paste(&mut self) -> (&'static str, Vec<String>, Option<String>) {
        match self.compositor.clipboard().unwrap() {
            Held::Nothing => ("nothing", Vec::new(), None),
            Held::Copied(text) => ("automation", Vec::new(), Some(text.to_string())),
            Held::App { types, text } => {
                let Some(mut written) = text else {
                    return ("app", types, None);
                };
                loop {
                    self.pump();
                    if let Some(text) = written.try_recv().unwrap() {
                        return ("app", types, Some(text.unwrap()));
                    }
                    std::thread::sleep(Duration::from_millis(1));
                }
            }
        }
    }
}

#[test]
fn the_clipboard_holds_what_the_app_copied() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);
    assert_eq!(harness.paste(), ("nothing", Vec::new(), None));

    let _source = harness.copy_from_client(&["text/plain", "text/plain;charset=utf-8"], "Grüße");
    assert_eq!(
        harness.paste(),
        (
            "app",
            vec![
                "text/plain".to_owned(),
                "text/plain;charset=utf-8".to_owned()
            ],
            Some("Grüße".to_owned())
        )
    );
}

#[test]
fn what_the_app_copied_as_no_text_has_only_its_types() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);

    let _source = harness.copy_from_client(&["image/png"], "");
    assert_eq!(harness.paste(), ("app", vec!["image/png".to_owned()], None));
}

#[test]
fn the_clipboard_is_empty_once_the_app_takes_back_what_it_copied() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);

    let source = harness.copy_from_client(&["text/plain;charset=utf-8"], "Gone");
    source.destroy();
    harness.pump();
    assert_eq!(harness.paste(), ("nothing", Vec::new(), None));
}

#[test]
fn the_clipboard_holds_what_the_automation_tool_copied_until_the_app_copies() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let (surface, _xdg_surface, _toplevel) = harness.window();
    harness.show(&surface, 800, 600, 0xff00_0000);

    harness.compositor.copy("Hallo");
    assert_eq!(
        harness.paste(),
        ("automation", Vec::new(), Some("Hallo".to_owned()))
    );

    let _source = harness.copy_from_client(&["text/plain;charset=utf-8"], "Mine");
    assert_eq!(
        harness.paste(),
        (
            "app",
            vec!["text/plain;charset=utf-8".to_owned()],
            Some("Mine".to_owned())
        )
    );
}
