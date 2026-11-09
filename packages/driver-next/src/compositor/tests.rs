//! The compositor as a client sees it, with no GTK: a raw Wayland client on
//! one end of a socket pair, the compositor on the other, both driven in turn
//! on this thread, so each test is exact and quick.

use std::collections::HashMap;
use std::fs::File;
use std::io::Write as _;
use std::os::fd::AsFd;
use std::os::unix::net::UnixStream;

use smithay::reexports::wayland_server::Display;
use wayland_client::protocol::{
    wl_buffer, wl_compositor, wl_keyboard, wl_registry, wl_seat, wl_shm, wl_shm_pool,
    wl_subcompositor, wl_subsurface, wl_surface,
};
use wayland_client::{Connection, Dispatch, EventQueue, Proxy, QueueHandle, WEnum, delegate_noop};
use wayland_protocols::wp::tearing_control::v1::client::{
    wp_tearing_control_manager_v1, wp_tearing_control_v1,
};
use wayland_protocols::xdg::shell::client::{
    xdg_popup, xdg_positioner, xdg_surface, xdg_toplevel, xdg_wm_base,
};

use super::{Area, Compositor, WindowMode, capture};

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
}

/// The compositor and a client of it.
struct Harness {
    display: Display<Compositor>,
    compositor: Compositor,
    connection: Connection,
    queue: EventQueue<Events>,
    events: Events,
}

impl Harness {
    fn new(width: i32, height: i32, mode: WindowMode) -> Self {
        let display = Display::<Compositor>::new().unwrap();
        let compositor = Compositor::new(display.handle(), (width, height).into(), mode).unwrap();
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
        };
        let handle = harness.queue.handle();
        harness.connection.display().get_registry(&handle, ());
        harness.pump();
        let _seat: wl_seat::WlSeat = harness.bind();
        harness.pump();
        harness
    }

    /// Lets each side handle what the other sent, until both are done, or
    /// the compositor has ended the client for a protocol error.
    fn pump(&mut self) {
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
    fn buffer(&self, width: i32, height: i32, pixel: u32) -> wl_buffer::WlBuffer {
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
    fn window(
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
    fn show(&mut self, surface: &wl_surface::WlSurface, width: i32, height: i32, pixel: u32) {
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
    assert!(harness.compositor.focused_app_window().is_some());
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
    // The app's window is the parent's still.
    assert!(harness.compositor.focused_app_window().is_some());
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

    let image = capture(&harness.compositor, Area::Window).unwrap();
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
fn a_surface_has_one_tearing_control() {
    let mut harness = Harness::new(800, 600, WindowMode::Fullscreen);
    let compositor: wl_compositor::WlCompositor = harness.bind();
    let manager: wp_tearing_control_manager_v1::WpTearingControlManagerV1 = harness.bind();
    let surface = compositor.create_surface(&harness.handle(), ());
    let control = manager.get_tearing_control(&surface, &harness.handle(), ());
    control.set_presentation_hint(wp_tearing_control_v1::PresentationHint::Async);
    harness.pump();
    assert!(harness.connection.protocol_error().is_none());

    // Destroyed, it can have another; a second at once is the client's error.
    control.destroy();
    manager.get_tearing_control(&surface, &harness.handle(), ());
    harness.pump();
    assert!(harness.connection.protocol_error().is_none());
    manager.get_tearing_control(&surface, &harness.handle(), ());
    harness.pump();
    assert!(harness.connection.protocol_error().is_some());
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
        _: &mut Self,
        seat: &wl_seat::WlSeat,
        event: wl_seat::Event,
        (): &(),
        _: &Connection,
        handle: &QueueHandle<Self>,
    ) {
        if let wl_seat::Event::Capabilities {
            capabilities: WEnum::Value(capabilities),
        } = event
            && capabilities.contains(wl_seat::Capability::Keyboard)
        {
            seat.get_keyboard(handle, ());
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
            _ => {}
        }
    }
}

delegate_noop!(Events: ignore wl_compositor::WlCompositor);
delegate_noop!(Events: ignore wl_surface::WlSurface);
delegate_noop!(Events: ignore wl_subcompositor::WlSubcompositor);
delegate_noop!(Events: ignore wl_subsurface::WlSubsurface);
delegate_noop!(Events: ignore wl_shm::WlShm);
delegate_noop!(Events: ignore wl_shm_pool::WlShmPool);
delegate_noop!(Events: ignore wl_buffer::WlBuffer);
delegate_noop!(Events: ignore xdg_positioner::XdgPositioner);
delegate_noop!(Events: ignore wp_tearing_control_manager_v1::WpTearingControlManagerV1);
delegate_noop!(Events: ignore wp_tearing_control_v1::WpTearingControlV1);
