//! tearing-control-v1, which Mesa's Vulkan driver binds and Smithay doesn't
//! offer: a client says whether a surface's frames may tear. The output never
//! scans out, so nothing tears, and the hint changes nothing; the protocol
//! only checks that a surface has one tearing control at a time.

use std::sync::Mutex;

use smithay::reexports::wayland_protocols::wp::tearing_control::v1::server::{
    wp_tearing_control_manager_v1::{self, WpTearingControlManagerV1},
    wp_tearing_control_v1::{self, WpTearingControlV1},
};
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;
use smithay::reexports::wayland_server::{
    Client, DataInit, Dispatch, DisplayHandle, GlobalDispatch, New, Resource, Weak,
    backend::ClientId, backend::GlobalId,
};
use smithay::wayland::compositor::with_states;
use smithay::wayland::{Dispatch2, GlobalDispatch2};

/// The manager's global.
pub struct TearingControlManager {
    _global: GlobalId,
}

impl TearingControlManager {
    pub fn new<D>(display: &DisplayHandle) -> Self
    where
        D: GlobalDispatch<WpTearingControlManagerV1, ManagerData> + 'static,
    {
        Self {
            _global: display.create_global::<D, WpTearingControlManagerV1, _>(1, ManagerData),
        }
    }
}

/// The manager's data.
pub struct ManagerData;

/// A tearing control's data: its surface.
pub struct ControlData(Weak<WlSurface>);

/// Whether a surface has a tearing control, in its data.
#[derive(Default)]
struct HasTearingControl(Mutex<bool>);

/// Marks whether `surface` has a tearing control, and returns whether it had.
fn set_has_control(surface: &WlSurface, has: bool) -> bool {
    with_states(surface, |states| {
        states
            .data_map
            .insert_if_missing_threadsafe(HasTearingControl::default);
        let marker = states
            .data_map
            .get::<HasTearingControl>()
            .expect("inserted above");
        let mut current = marker
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        std::mem::replace(&mut *current, has)
    })
}

impl<D> GlobalDispatch2<WpTearingControlManagerV1, D> for ManagerData
where
    D: Dispatch<WpTearingControlManagerV1, ManagerData> + 'static,
{
    fn bind(
        &self,
        _state: &mut D,
        _handle: &DisplayHandle,
        _client: &Client,
        resource: New<WpTearingControlManagerV1>,
        data_init: &mut DataInit<'_, D>,
    ) {
        data_init.init(resource, ManagerData);
    }
}

impl<D> Dispatch2<WpTearingControlManagerV1, D> for ManagerData
where
    D: Dispatch<WpTearingControlV1, ControlData> + 'static,
{
    fn request(
        &self,
        _state: &mut D,
        _client: &Client,
        resource: &WpTearingControlManagerV1,
        request: wp_tearing_control_manager_v1::Request,
        _dhandle: &DisplayHandle,
        data_init: &mut DataInit<'_, D>,
    ) {
        match request {
            wp_tearing_control_manager_v1::Request::GetTearingControl { id, surface } => {
                if set_has_control(&surface, true) {
                    resource.post_error(
                        wp_tearing_control_manager_v1::Error::TearingControlExists,
                        "the surface has a tearing control already",
                    );
                    return;
                }
                data_init.init(id, ControlData(surface.downgrade()));
            }
            wp_tearing_control_manager_v1::Request::Destroy => {}
            _ => unreachable!("tearing-control-v1 has no other requests"),
        }
    }
}

impl<D> Dispatch2<WpTearingControlV1, D> for ControlData {
    fn request(
        &self,
        _state: &mut D,
        _client: &Client,
        _resource: &WpTearingControlV1,
        request: wp_tearing_control_v1::Request,
        _dhandle: &DisplayHandle,
        _data_init: &mut DataInit<'_, D>,
    ) {
        match request {
            // A hint for scanout, which a headless output never does.
            wp_tearing_control_v1::Request::SetPresentationHint { .. }
            | wp_tearing_control_v1::Request::Destroy => {}
            _ => unreachable!("tearing-control-v1 has no other requests"),
        }
    }

    fn destroyed(&self, _state: &mut D, _client: ClientId, _resource: &WpTearingControlV1) {
        if let Ok(surface) = self.0.upgrade() {
            set_has_control(&surface, false);
        }
    }
}
