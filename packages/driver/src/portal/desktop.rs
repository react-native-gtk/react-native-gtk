//! What GTK asks of every desktop's portal once it uses one, which the
//! driver's desktop answers as having nothing to say: the Settings portal,
//! with no settings, as GTK's settings file has them (desktop.rs); the
//! `OpenURI` portal, as the desktop has no other apps to open anything with;
//! the `ProxyResolver` portal, which `GLib` asks for every connection's proxy
//! in a sandbox, as the desktop has no proxy; and the host portal's registry,
//! which apps outside a sandbox tell their ID.

// zbus's interfaces read the arguments the methods don't use.
#![allow(clippy::used_underscore_binding)]

use std::collections::HashMap;

use zbus::{OwnedObjectPath, OwnedVariant, interface};

use super::PortalError;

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
