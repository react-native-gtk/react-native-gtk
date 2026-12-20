//! The compositor an app runs on: a headless Wayland compositor, one for each
//! launch, with a virtual output and a seat. It offers the protocols GTK binds
//! on a desktop compositor, at the versions Smithay has, and no others, each
//! one added on purpose, as each changes how GTK behaves:
//!
//! - shell.rs places, sizes, activates and focuses its windows and popups;
//! - frames.rs paces its frames, as an output that refreshes at 60 Hz while
//!   anything asks it to;
//! - capture.rs composites what it shows, for screenshots;
//! - clipboard.rs holds what another app copies, and reads what the app
//!   copied;
//! - driven.rs hears what a development build of the app says of itself.
//!
//! It never draws: it has no renderer, only the buffers clients give it.

mod capture;
mod clipboard;
mod driven;
mod frames;
mod input;
mod shell;
mod shm;
#[cfg(test)]
pub(crate) mod tests;

use std::sync::Arc;

use smithay::desktop::{PopupManager, Space, Window};
use smithay::input::dnd::{DnDGrab, DndGrabHandler, GrabType, Source};
use smithay::input::keyboard::{XkbConfig, xkb};
use smithay::input::pointer::{CursorImageStatus, Focus};
use smithay::input::{Seat, SeatHandler, SeatState};
use smithay::output::{Mode, Output, PhysicalProperties, Scale, Subpixel};
use smithay::reexports::wayland_server::backend::{ClientData, ClientId, DisconnectReason};
use smithay::reexports::wayland_server::protocol::wl_buffer::WlBuffer;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;
use smithay::reexports::wayland_server::{Client, DisplayHandle, Resource};
use smithay::utils::{Logical, Serial, Size};
use smithay::wayland::buffer::BufferHandler;
use smithay::wayland::commit_timing::CommitTimingManagerState;
use smithay::wayland::compositor::{CompositorClientState, CompositorHandler, CompositorState};
use smithay::wayland::cursor_shape::CursorShapeManagerState;
use smithay::wayland::fifo::FifoManagerState;
use smithay::wayland::output::{OutputHandler, OutputManagerState};
use smithay::wayland::presentation::PresentationState;
use smithay::wayland::selection::data_device::{
    DataDeviceHandler, DataDeviceState, WaylandDndGrabHandler, set_data_device_focus,
};
use smithay::wayland::shell::xdg::XdgShellState;
use smithay::wayland::shm::{ShmHandler, ShmState};
use smithay::wayland::single_pixel_buffer::SinglePixelBufferState;
use smithay::wayland::viewporter::ViewporterState;
use smithay::wayland::xdg_foreign::{XdgForeignHandler, XdgForeignState};

pub use capture::{Area, CaptureError, Image, capture, capture_sized};
pub use clipboard::{Held, TEXT};
pub use frames::{FrameClock, REFRESH_PERIOD};
pub use shell::{WindowMode, is_active, title_and_app_id, window_id};

/// The output's refresh rate, in millihertz, as Weston's headless output has.
const REFRESH_MILLIHERTZ: i32 = 60_000;
/// The keyboard's repeat delay and rate, in milliseconds and keys a second,
/// as Weston's.
const REPEAT_DELAY_MS: i32 = 400;
const REPEAT_RATE: i32 = 40;
/// The presentation clock: the monotonic clock, which GDK's frame clock reads,
/// as Mutter's.
const PRESENTATION_CLOCK: u32 =
    <smithay::utils::Monotonic as smithay::utils::ClockSource>::ID as u32;

/// What the compositor knows of each client.
#[derive(Default)]
pub struct ClientState {
    compositor_state: CompositorClientState,
}

impl ClientData for ClientState {
    fn initialized(&self, _client_id: ClientId) {}
    fn disconnected(&self, _client_id: ClientId, _reason: DisconnectReason) {}
}

/// The compositor's state, which Smithay's protocol handlers act on.
pub struct Compositor {
    pub display_handle: DisplayHandle,
    pub space: Space<Window>,
    pub popups: PopupManager,
    pub seat: Seat<Self>,
    pub output: Output,
    pub frame_clock: FrameClock,
    /// How the shell shows top-level windows.
    mode: WindowMode,
    /// Top-level windows whose surface has no buffer yet, which map once it
    /// has one.
    unmapped: Vec<Window>,
    /// The id the next window to map gets.
    next_window_id: u32,
    /// When a surface last committed, on the monotonic clock.
    pub last_commit: std::time::Duration,
    /// When what the output shows last changed: a surface committed, or a
    /// window or a popup went.
    pub last_change: std::time::Duration,
    /// The cursor the client under the pointer last set.
    pub cursor: CursorImageStatus,
    /// What is pressed.
    pressed: input::Pressed,
    /// What a development build of the app says (driven.rs).
    pub driven: driven::Driven,
    /// The types the app offered what it last copied as (clipboard.rs).
    copied_types: Vec<String>,

    surface_state: CompositorState,
    xdg_shell_state: XdgShellState,
    shm_state: ShmState,
    seat_state: SeatState<Self>,
    data_device_state: DataDeviceState,
    _output_manager_state: OutputManagerState,
    _viewporter_state: ViewporterState,
    _presentation_state: PresentationState,
    _fifo_manager_state: FifoManagerState,
    _commit_timing_manager_state: CommitTimingManagerState,
    _single_pixel_buffer_state: SinglePixelBufferState,
    _cursor_shape_manager_state: CursorShapeManagerState,
    /// What lets the desktop's portal show a dialog over the app's window,
    /// as GTK exports the window's handle before it asks the portal.
    xdg_foreign_state: XdgForeignState,
}

impl Compositor {
    /// A compositor on `display_handle`, with an output of `size` logical
    /// pixels at `scale`, which shows top-level windows as `mode` says.
    ///
    /// # Errors
    ///
    /// If the keyboard's keymap can't be compiled.
    pub fn new(
        display_handle: DisplayHandle,
        size: Size<i32, Logical>,
        scale: i32,
        mode: WindowMode,
    ) -> Result<Self, String> {
        let dh = &display_handle;
        let mut seat_state = SeatState::new();
        let mut seat = seat_state.new_wl_seat(dh, "seat0");
        // The keymap a US keyboard has, whatever the environment says.
        seat.add_keyboard_with_context_flags(
            XkbConfig {
                rules: "evdev",
                model: "pc105",
                layout: "us",
                variant: "",
                options: None,
            },
            REPEAT_DELAY_MS,
            REPEAT_RATE,
            xkb::CONTEXT_NO_ENVIRONMENT_NAMES,
        )
        .map_err(|error| format!("the keyboard's keymap could not be compiled: {error}"))?;
        seat.add_pointer();
        seat.add_touch();

        let output = new_output(dh, size, scale);
        let mut space = Space::default();
        space.map_output(&output, (0, 0));

        Ok(Self {
            space,
            popups: PopupManager::default(),
            seat,
            frame_clock: FrameClock::new(),
            mode,
            unmapped: Vec::new(),
            next_window_id: 1,
            last_commit: std::time::Duration::ZERO,
            last_change: std::time::Duration::ZERO,
            cursor: CursorImageStatus::default_named(),
            pressed: input::Pressed::default(),
            driven: driven::Driven::new(dh),
            copied_types: Vec::new(),
            surface_state: CompositorState::new::<Self>(dh),
            xdg_shell_state: shell::new_state(dh),
            shm_state: ShmState::new::<Self>(dh, Vec::new()),
            seat_state,
            data_device_state: DataDeviceState::new::<Self>(dh),
            _output_manager_state: OutputManagerState::new(),
            _viewporter_state: ViewporterState::new::<Self>(dh),
            _presentation_state: PresentationState::new::<Self>(dh, PRESENTATION_CLOCK),
            _fifo_manager_state: FifoManagerState::new::<Self>(dh),
            _commit_timing_manager_state: CommitTimingManagerState::new::<Self>(dh),
            _single_pixel_buffer_state: SinglePixelBufferState::new::<Self>(dh),
            _cursor_shape_manager_state: CursorShapeManagerState::new::<Self>(dh),
            xdg_foreign_state: XdgForeignState::new::<Self>(dh),
            output,
            display_handle,
        })
    }

    /// Says what the output shows has changed, and asks for the refresh that
    /// shows it.
    fn scene_changed(&mut self) {
        self.last_change = self.now();
        self.frame_clock.request_frame();
    }

    /// The keymap the seat's keyboard sends clients.
    pub fn keymap(&mut self) -> Option<String> {
        let keyboard = self.seat.get_keyboard()?;
        Some(keyboard.with_xkb_state(self, |context| {
            context
                .xkb()
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .keymap_as_string()
        }))
    }
}

/// The virtual output: `size` logical pixels at `scale`, at 60 Hz, named as
/// Weston's headless output is, with its physical size in millimeters its
/// size in pixels, as Weston gives it.
fn new_output(dh: &DisplayHandle, size: Size<i32, Logical>, scale: i32) -> Output {
    let size = size.to_physical(scale);
    let output = Output::new(
        "headless".to_owned(),
        PhysicalProperties {
            size: (size.w, size.h).into(),
            subpixel: Subpixel::Unknown,
            make: "React Native GTK".to_owned(),
            model: "headless".to_owned(),
            serial_number: String::new(),
        },
    );
    let mode = Mode {
        size,
        refresh: REFRESH_MILLIHERTZ,
    };
    output.change_current_state(
        Some(mode),
        None,
        Some(Scale::Integer(scale)),
        Some((0, 0).into()),
    );
    output.set_preferred(mode);
    output.create_global::<Compositor>(dh);
    output
}

impl CompositorHandler for Compositor {
    fn compositor_state(&mut self) -> &mut CompositorState {
        &mut self.surface_state
    }

    fn client_compositor_state<'a>(&self, client: &'a Client) -> &'a CompositorClientState {
        &client
            .get_data::<ClientState>()
            .expect("every client is inserted with its state")
            .compositor_state
    }

    fn commit(&mut self, surface: &WlSurface) {
        smithay::backend::renderer::utils::on_commit_buffer_handler::<Self>(surface);
        self.handle_shell_commit(surface);
        self.last_commit = self.now();
        self.scene_changed();
    }
}

impl BufferHandler for Compositor {
    fn buffer_destroyed(&mut self, _buffer: &WlBuffer) {}
}

impl ShmHandler for Compositor {
    fn shm_state(&self) -> &ShmState {
        &self.shm_state
    }
}

impl SeatHandler for Compositor {
    type KeyboardFocus = WlSurface;
    type PointerFocus = WlSurface;
    type TouchFocus = WlSurface;

    fn seat_state(&mut self) -> &mut SeatState<Self> {
        &mut self.seat_state
    }

    fn cursor_image(&mut self, _seat: &Seat<Self>, image: CursorImageStatus) {
        self.cursor = image;
    }

    fn focus_changed(&mut self, seat: &Seat<Self>, focused: Option<&WlSurface>) {
        let client = focused.and_then(|surface| self.display_handle.get_client(surface.id()).ok());
        set_data_device_focus(&self.display_handle, seat, client);
    }
}

impl DataDeviceHandler for Compositor {
    fn data_device_state(&mut self) -> &mut DataDeviceState {
        &mut self.data_device_state
    }
}

impl DndGrabHandler for Compositor {}

impl WaylandDndGrabHandler for Compositor {
    fn dnd_requested<S: Source>(
        &mut self,
        source: S,
        _icon: Option<WlSurface>,
        seat: Seat<Self>,
        serial: Serial,
        grab_type: GrabType,
    ) {
        match grab_type {
            GrabType::Pointer => {
                let Some(pointer) = seat.get_pointer() else {
                    source.cancel();
                    return;
                };
                let Some(start) = pointer.grab_start_data() else {
                    source.cancel();
                    return;
                };
                let grab = DnDGrab::new_pointer(&self.display_handle, start, source, seat);
                pointer.set_grab(self, grab, serial, Focus::Keep);
            }
            GrabType::Touch => {
                let Some(touch) = seat.get_touch() else {
                    source.cancel();
                    return;
                };
                let Some(start) = touch.grab_start_data() else {
                    source.cancel();
                    return;
                };
                let grab = DnDGrab::new_touch(&self.display_handle, start, source, seat);
                touch.set_grab(self, grab, serial);
            }
        }
    }
}

impl OutputHandler for Compositor {}

impl XdgForeignHandler for Compositor {
    fn xdg_foreign_state(&mut self) -> &mut XdgForeignState {
        &mut self.xdg_foreign_state
    }
}

impl smithay::wayland::pointer_constraints::PointerConstraintsHandler for Compositor {}

impl smithay::input::tablet::TabletSeatHandler for Compositor {
    type ToolFocus = WlSurface;
}

smithay::delegate_dispatch2!(Compositor);

/// The client state each client is inserted with.
pub fn new_client_state() -> Arc<ClientState> {
    Arc::new(ClientState::default())
}
