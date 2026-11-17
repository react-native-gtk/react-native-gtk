//! What GTK asks of every desktop's portal once it uses one, which the
//! driver's desktop answers as having nothing to say: the Settings portal,
//! with no settings, as GTK's settings file has them (desktop.rs); the
//! Inhibit portal, whose session never ends; the `OpenURI` portal, as the
//! desktop has no other apps to open anything with; the `ProxyResolver`
//! portal, which `GLib` asks for every connection's proxy in a sandbox, as the
//! desktop has no proxy; and the host portal's
//! registry, which apps outside a sandbox tell their ID.

// zbus's interfaces read the arguments the methods don't use.
#![allow(clippy::used_underscore_binding)]

use std::collections::HashMap;

use zbus::OwnedObjectPath;
use zbus::message::Header;
use zbus::{Connection, OwnedVariant, interface};

use super::{PortalError, handle_path};

pub struct Settings;

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.Settings", spawn = false)]
impl Settings {
    /// Every setting in the namespaces: none.
    fn read_all(&self, _namespaces: Vec<String>) -> HashMap<String, HashMap<String, OwnedVariant>> {
        HashMap::new()
    }

    fn read(&self, namespace: &str, key: &str) -> Result<OwnedVariant, PortalError> {
        Err(not_found(namespace, key))
    }

    fn read_one(&self, namespace: &str, key: &str) -> Result<OwnedVariant, PortalError> {
        Err(not_found(namespace, key))
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        2
    }
}

fn not_found(namespace: &str, key: &str) -> PortalError {
    PortalError::NotFound(format!(
        "the driver's desktop has no setting {namespace} {key}"
    ))
}

pub struct Inhibit;

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.Inhibit", spawn = false)]
impl Inhibit {
    /// Inhibits what `flags` says, until the app closes the Request: which
    /// nothing on the driver's desktop would do anyway.
    async fn inhibit(
        &self,
        _window: String,
        _flags: u32,
        options: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        request(options, &header, connection).await
    }

    /// Monitors the session, whose state never changes, as it never ends.
    async fn create_monitor(
        &self,
        _window: String,
        options: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        request(options, &header, connection).await
    }

    fn query_end_response(&self, _session_handle: OwnedObjectPath) {}

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        3
    }
}

/// A Request, which has no answer, at the path the call's options say.
async fn request(
    mut options: HashMap<String, OwnedVariant>,
    header: &Header<'_>,
    connection: &Connection,
) -> Result<OwnedObjectPath, PortalError> {
    let sender = header
        .sender()
        .map(ToString::to_string)
        .ok_or_else(|| PortalError::InvalidArgument("the call has no sender".to_owned()))?;
    let token = options
        .remove("handle_token")
        .map(String::try_from)
        .transpose()
        .map_err(|_| PortalError::InvalidArgument("`handle_token` must be a string".to_owned()))?
        .unwrap_or_else(|| "inhibit".to_owned());
    let handle = handle_path(&sender, &token).map_err(PortalError::InvalidArgument)?;
    connection.object_server().at(&handle, Unanswered).await?;
    Ok(handle)
}

/// A Request the app closes, as it ends an inhibition.
struct Unanswered;

#[interface(name = "org.freedesktop.portal.Request", spawn = false)]
impl Unanswered {
    async fn close(
        &self,
        #[zbus(signal_emitter)] emitter: zbus::object_server::SignalEmitter<'_>,
        #[zbus(object_server)] server: &zbus::ObjectServer,
    ) -> zbus::fdo::Result<()> {
        server.remove::<Self, _>(emitter.path()).await?;
        Ok(())
    }
}

pub struct OpenUri;

#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.OpenURI", spawn = false)]
impl OpenUri {
    #[zbus(name = "OpenURI")]
    fn open_uri(
        &self,
        _window: String,
        uri: String,
        _options: HashMap<String, OwnedVariant>,
    ) -> Result<OwnedObjectPath, PortalError> {
        Err(no_app(&uri))
    }

    fn open_file(
        &self,
        _window: String,
        _fd: zbus::OwnedFd,
        _options: HashMap<String, OwnedVariant>,
    ) -> Result<OwnedObjectPath, PortalError> {
        Err(no_app("the file"))
    }

    fn open_directory(
        &self,
        _window: String,
        _fd: zbus::OwnedFd,
        _options: HashMap<String, OwnedVariant>,
    ) -> Result<OwnedObjectPath, PortalError> {
        Err(no_app("the directory"))
    }

    /// Whether an app opens URIs with the scheme: none does.
    fn scheme_supported(&self, _scheme: String, _options: HashMap<String, OwnedVariant>) -> bool {
        false
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        5
    }
}

fn no_app(what: &str) -> PortalError {
    PortalError::NotFound(format!("the driver's desktop has no app to open {what}"))
}

pub struct ProxyResolver;

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.ProxyResolver", spawn = false)]
impl ProxyResolver {
    /// The proxies to reach `uri` through: none, a direct connection.
    fn lookup(&self, _uri: String) -> Vec<String> {
        vec!["direct://".to_owned()]
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        1
    }
}

pub struct Registry;

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.host.portal.Registry", spawn = false)]
impl Registry {
    /// Takes the app's ID, which the driver's portals know from the name
    /// the app owns instead.
    fn register(&self, _app_id: String, _options: HashMap<String, OwnedVariant>) {}

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        1
    }
}
