//! `rngtk_driven_v1`, the protocol a development build of a React Native GTK
//! app speaks with the compositor (the host's
//! `protocols/rngtk-driven-v1.xml`): the app says when it has drawn its first
//! views, and, asked, when it has settled, on the connection its input and
//! its commits come on, so what it says arrives in order with its commits.

use smithay::reexports::wayland_server::{
    Client, DataInit, DisplayHandle, New, Resource, WEnum,
    backend::{ClientId, GlobalId},
};
use smithay::wayland::{Dispatch2, GlobalDispatch2};

use super::Compositor;
use crate::protocol::Pending;

#[allow(
    dead_code,
    non_camel_case_types,
    non_upper_case_globals,
    unused_imports,
    clippy::all,
    clippy::pedantic
)]
mod generated {
    pub mod server {
        use smithay::reexports::wayland_server;
        use smithay::reexports::wayland_server::protocol::*;

        pub mod __interfaces {
            use smithay::reexports::wayland_server::backend as wayland_backend;
            use smithay::reexports::wayland_server::protocol::__interfaces::*;
            wayland_scanner::generate_interfaces!("../gtk/host/protocols/rngtk-driven-v1.xml");
        }
        use self::__interfaces::*;

        wayland_scanner::generate_server_code!("../gtk/host/protocols/rngtk-driven-v1.xml");
    }
}

use generated::server::rngtk_driven_v1::{self, RngtkDrivenV1};

/// The global, and what the app said on it.
pub struct Driven {
    _global: GlobalId,
    /// The app's binding, once it has bound the global.
    binding: Option<RngtkDrivenV1>,
    /// Whether the app has drawn its first views.
    pub ready: bool,
    /// The serial the last `settle` went with.
    serial: u32,
    /// The app's answer to the last `settle`, with what it still waited
    /// for.
    pub settled: Option<Vec<Pending>>,
}

impl Driven {
    pub fn new(display: &DisplayHandle) -> Self {
        Self {
            _global: display.create_global::<Compositor, RngtkDrivenV1, _>(1, GlobalData),
            binding: None,
            ready: false,
            serial: 0,
            settled: None,
        }
    }

    /// Whether the app has bound the global, and so says when it has
    /// settled.
    pub fn is_bound(&self) -> bool {
        self.binding.as_ref().is_some_and(Resource::is_alive)
    }

    /// Asks the app to say once it has settled, waiting at most `timeout_ms`
    /// itself. Its answer comes to `settled`.
    pub fn ask_settle(&mut self, timeout_ms: u32) {
        self.serial = self.serial.wrapping_add(1);
        self.settled = None;
        if let Some(binding) = &self.binding {
            binding.settle(self.serial, timeout_ms);
        }
    }
}

/// The global's data.
pub struct GlobalData;

/// A binding's data.
pub struct BindingData;

impl GlobalDispatch2<RngtkDrivenV1, Compositor> for GlobalData {
    fn bind(
        &self,
        state: &mut Compositor,
        _handle: &DisplayHandle,
        _client: &Client,
        resource: New<RngtkDrivenV1>,
        data_init: &mut DataInit<'_, Compositor>,
    ) {
        let binding = data_init.init(resource, BindingData);
        state.driven.binding = Some(binding);
    }
}

impl Dispatch2<RngtkDrivenV1, Compositor> for BindingData {
    fn request(
        &self,
        state: &mut Compositor,
        _client: &Client,
        resource: &RngtkDrivenV1,
        request: rngtk_driven_v1::Request,
        _dhandle: &DisplayHandle,
        _data_init: &mut DataInit<'_, Compositor>,
    ) {
        if state.driven.binding.as_ref() != Some(resource) {
            return;
        }
        match request {
            rngtk_driven_v1::Request::Ready => state.driven.ready = true,
            rngtk_driven_v1::Request::Settled { serial, pending } => {
                if serial == state.driven.serial {
                    let bits = match pending {
                        WEnum::Value(pending) => pending.bits(),
                        WEnum::Unknown(bits) => bits,
                    };
                    state.driven.settled = Some(pending_of(bits));
                }
            }
            rngtk_driven_v1::Request::Destroy => state.driven.binding = None,
        }
    }

    fn destroyed(&self, state: &mut Compositor, _client: ClientId, resource: &RngtkDrivenV1) {
        if state.driven.binding.as_ref() == Some(resource) {
            state.driven.binding = None;
        }
    }
}

/// What the app's `pending` says it still waited for.
fn pending_of(pending: u32) -> Vec<Pending> {
    use rngtk_driven_v1::Pending as Bit;
    [
        (Bit::Javascript, Pending::Javascript),
        (Bit::Timer, Pending::Timer),
        (Bit::Mounting, Pending::Mounting),
        (Bit::Images, Pending::Images),
        (Bit::Network, Pending::Network),
    ]
    .into_iter()
    .filter(|(bit, _)| pending & bit.bits() != 0)
    .map(|(_, pending)| pending)
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pending_bits_are_read_in_order() {
        assert_eq!(pending_of(0), []);
        assert_eq!(
            pending_of(2 | 8 | 16),
            [Pending::Timer, Pending::Images, Pending::Network]
        );
    }
}
