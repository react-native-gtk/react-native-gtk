//! The `FileChooser` portal, version 4: the file dialogs the app opens, which
//! the automation tool reads and answers as a person does (mod.rs), as the desktop
//! shows them, each with a Request of its own, which the answer comes on.

// zbus's interfaces read the arguments the methods don't use.
#![allow(clippy::used_underscore_binding)]

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use futures_channel::oneshot;
use futures_util::future::{Either, select};

use zbus::OwnedObjectPath;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, OwnedVariant, interface};

use super::{PortalError, handle_path};
use crate::protocol::{FileChooserInfo, FileChooserKind, FileFilter};

/// The portal's version: `current_folder` for `OpenFile`.
const VERSION: u32 = 4;

/// An open dialog: the app's connection, which opened it, the path of its
/// Request, and the dialog as the protocol says it.
pub struct Open {
    pub sender: String,
    pub handle: OwnedObjectPath,
    pub info: FileChooserInfo,
}

/// The dialogs open, in the order they opened, and what waits for one to
/// open.
#[derive(Clone, Default)]
pub struct Dialogs(Arc<Mutex<DialogList>>);

#[derive(Default)]
pub struct DialogList {
    pub open: Vec<Open>,
    waiting: Vec<oneshot::Sender<()>>,
}

impl Dialogs {
    pub fn lock(&self) -> MutexGuard<'_, DialogList> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// Returns once a dialog is open, as the app opens one after the
    /// compositor and the bus have done their part, or false if none opens
    /// in `timeout`.
    pub async fn wait_open(&self, timeout: Duration) -> bool {
        let opened = {
            let mut list = self.lock();
            if !list.open.is_empty() {
                return true;
            }
            let (sender, opened) = oneshot::channel();
            list.waiting.push(sender);
            opened
        };
        let (timer, timed_out) = oneshot::channel::<()>();
        thread::spawn(move || {
            thread::sleep(timeout);
            let _ = timer.send(());
        });
        matches!(select(opened, timed_out).await, Either::Left((Ok(()), _)))
    }
}

pub struct FileChooser {
    pub dialogs: Dialogs,
}

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.FileChooser", spawn = false)]
impl FileChooser {
    /// Opens a dialog to choose files, or a directory, to open.
    async fn open_file(
        &self,
        _parent_window: String,
        title: String,
        options: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        self.open(FileChooserKind::Open, title, options, &header, connection)
            .await
    }

    /// Opens a dialog to choose where to save a file.
    async fn save_file(
        &self,
        _parent_window: String,
        title: String,
        options: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        self.open(FileChooserKind::Save, title, options, &header, connection)
            .await
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        VERSION
    }
}

impl FileChooser {
    /// Reads a dialog, and keeps it open, with its Request, until the
    /// automation tool answers it or the app closes it.
    async fn open(
        &self,
        kind: FileChooserKind,
        title: String,
        mut options: HashMap<String, OwnedVariant>,
        header: &Header<'_>,
        connection: &Connection,
    ) -> Result<OwnedObjectPath, PortalError> {
        let sender = header
            .sender()
            .map(ToString::to_string)
            .ok_or_else(|| PortalError::InvalidArgument("the call has no sender".to_owned()))?;
        let token = take(&mut options, "handle_token", String::try_from)
            .map_err(PortalError::InvalidArgument)?
            .unwrap_or_else(|| "t".to_owned());
        let handle = handle_path(&sender, &token).map_err(PortalError::InvalidArgument)?;
        let info = parse(kind, title, options).map_err(PortalError::InvalidArgument)?;
        connection
            .object_server()
            .at(
                &handle,
                Request {
                    dialogs: self.dialogs.clone(),
                },
            )
            .await?;
        let mut list = self.dialogs.lock();
        list.open.push(Open {
            sender,
            handle: handle.clone(),
            info,
        });
        for waiting in list.waiting.drain(..) {
            let _ = waiting.send(());
        }
        Ok(handle)
    }
}

/// A dialog's Request, which the app closes the dialog with.
struct Request {
    dialogs: Dialogs,
}

#[interface(name = "org.freedesktop.portal.Request", spawn = false)]
impl Request {
    /// Closes the dialog, with no answer.
    async fn close(
        &self,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        #[zbus(object_server)] server: &zbus::ObjectServer,
    ) -> zbus::fdo::Result<()> {
        let path = emitter.path().to_owned();
        self.dialogs
            .lock()
            .open
            .retain(|open| open.handle.as_ref() != path);
        server.remove::<Self, _>(&path).await?;
        Ok(())
    }
}

/// Answers the latest dialog open: with the files at `uris`, or cancels it
/// without. Removes its Request.
pub async fn answer(
    connection: &Connection,
    dialogs: &Dialogs,
    uris: Option<Vec<String>>,
) -> Result<(), String> {
    let open = {
        let open = &mut dialogs.lock().open;
        let Some(last) = open.last() else {
            return Err("the app has no file dialog open".to_owned());
        };
        if let Some(uris) = &uris {
            check_answer(&last.info, uris.len())?;
        }
        open.pop().expect("a dialog is open")
    };
    let _ = connection
        .object_server()
        .remove::<Request, _>(&open.handle)
        .await;
    // The URIs, none for a cancelled dialog, which xdg-desktop-portal sends
    // too, and GTK reads either way.
    let response = u32::from(uris.is_none());
    let uris = OwnedVariant::try_from(zbus::Variant::from(uris.unwrap_or_default()))
        .map_err(|error| error.to_string())?;
    let results = HashMap::from([("uris", uris)]);
    connection
        .emit_signal(
            Some(open.sender.as_str()),
            &open.handle,
            "org.freedesktop.portal.Request",
            "Response",
            &(response, results),
        )
        .await
        .map_err(|error| format!("the app did not get the dialog's answer: {error}"))
}

/// Refuses answers a person couldn't give: none, or more than one where the
/// dialog takes one.
fn check_answer(info: &FileChooserInfo, count: usize) -> Result<(), String> {
    let what = if info.directory { "directory" } else { "file" };
    match (count, info.multiple) {
        (0, _) => Err(format!(
            "a person chooses a {what} or cancels the dialog: choose at least one"
        )),
        (1, _) | (_, true) => Ok(()),
        (_, false) => Err(format!("the dialog takes one {what}, not {count}")),
    }
}

/// Reads a dialog's options, refusing what the automation tool's desktop doesn't
/// show, which a desktop may, so a test doesn't pass on what no one
/// checked: choices, and the files a save dialog starts with.
fn parse(
    kind: FileChooserKind,
    title: String,
    mut options: HashMap<String, OwnedVariant>,
) -> Result<FileChooserInfo, String> {
    let accept_label = take(&mut options, "accept_label", String::try_from)?;
    // Whether it holds the app's window, and its other button's label,
    // which GTK gives as well, though the portal's documentation doesn't
    // say it: what the automation tool's desktop doesn't show.
    take(&mut options, "modal", bool::try_from)?;
    take(&mut options, "cancel_label", String::try_from)?;
    let multiple = take(&mut options, "multiple", bool::try_from)?.unwrap_or(false);
    let directory = take(&mut options, "directory", bool::try_from)?.unwrap_or(false);
    if kind == FileChooserKind::Save && (multiple || directory) {
        return Err("a save dialog has no `multiple` or `directory`".to_owned());
    }
    let filters = take(&mut options, "filters", Vec::<Filter>::try_from)?
        .unwrap_or_default()
        .into_iter()
        .map(filter)
        .collect::<Result<Vec<_>, _>>()?;
    let current_filter = take(&mut options, "current_filter", Filter::try_from)?
        .map(filter)
        .transpose()?
        .map(|filter| filter.name);
    let choices = take(&mut options, "choices", Vec::<Choice>::try_from)?;
    if choices.is_some_and(|choices| !choices.is_empty()) {
        return Err("the automation tool's desktop doesn't show `choices` yet".to_owned());
    }
    let current_folder = take(&mut options, "current_folder", path)?;
    let current_name = take(&mut options, "current_name", String::try_from)?;
    if kind == FileChooserKind::Open && current_name.is_some() {
        return Err("an open dialog has no `current_name`".to_owned());
    }
    let mut keys: Vec<&String> = options.keys().collect();
    keys.sort();
    if let Some(key) = keys.first() {
        return Err(format!(
            "the automation tool's desktop doesn't show `{key}` on a file dialog yet"
        ));
    }
    Ok(FileChooserInfo {
        kind,
        title,
        accept_label,
        multiple,
        directory,
        filters,
        current_filter,
        current_folder,
        current_name,
    })
}

/// A filter, as the portal takes it: its name, and its patterns, each a
/// glob (0) or a MIME type (1).
type Filter = (String, Vec<(u32, String)>);

/// A choice, as the portal takes it: its id, label, options and default.
type Choice = (String, String, Vec<(String, String)>, String);

fn filter((name, patterns): Filter) -> Result<FileFilter, String> {
    let patterns = patterns
        .into_iter()
        .map(|(kind, pattern)| match kind {
            0 | 1 => Ok(pattern),
            other => Err(format!(
                "a filter's pattern is a glob (0) or a MIME type (1), not {other}"
            )),
        })
        .collect::<Result<_, _>>()?;
    Ok(FileFilter { name, patterns })
}

/// A path, as the portal takes it: its bytes, ending in a nul.
fn path(value: OwnedVariant) -> Result<String, zbus::Error> {
    let mut bytes = Vec::<u8>::try_from(value)?;
    if bytes.last() == Some(&0) {
        bytes.pop();
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

fn take<T, E>(
    options: &mut HashMap<String, OwnedVariant>,
    key: &str,
    convert: impl FnOnce(OwnedVariant) -> Result<T, E>,
) -> Result<Option<T>, String> {
    options
        .remove(key)
        .map(|value| {
            let signature = value.value_signature().to_string();
            convert(value).map_err(|_| format!("`{key}` can't be {signature}"))
        })
        .transpose()
}

#[cfg(test)]
mod tests {
    use zbus::Variant as Value;

    use super::*;

    fn options(entries: Vec<(&str, Value<'static>)>) -> HashMap<String, OwnedVariant> {
        entries
            .into_iter()
            .map(|(key, value)| (key.to_owned(), OwnedVariant::try_from(value).unwrap()))
            .collect()
    }

    #[test]
    fn a_dialog_is_read_with_its_filters() {
        let images: Filter = (
            "Images".to_owned(),
            vec![(1, "image/*".to_owned()), (0, "*.xcf".to_owned())],
        );
        let info = parse(
            FileChooserKind::Open,
            "Open Image".to_owned(),
            options(vec![
                ("multiple", Value::from(true)),
                ("modal", Value::from(true)),
                ("filters", Value::from(vec![images.clone()])),
                ("current_filter", Value::from(images)),
                ("current_folder", Value::from(b"/home/ada\0".to_vec())),
            ]),
        )
        .unwrap();
        assert!(info.multiple);
        assert_eq!(info.filters[0].patterns, ["image/*", "*.xcf"]);
        assert_eq!(info.current_filter.as_deref(), Some("Images"));
        assert_eq!(info.current_folder.as_deref(), Some("/home/ada"));
    }

    #[test]
    fn what_the_portal_refuses_is_said() {
        let refused = |kind, entries| parse(kind, String::new(), options(entries)).unwrap_err();
        assert!(
            refused(FileChooserKind::Save, vec![("multiple", Value::from(true))])
                .contains("`multiple`")
        );
        assert!(
            refused(
                FileChooserKind::Open,
                vec![("multiple", Value::from("yes"))]
            )
            .contains("can't be s")
        );
        assert!(
            refused(
                FileChooserKind::Open,
                vec![("current_file", Value::from(b"/a\0".to_vec()))]
            )
            .contains("`current_file`")
        );
    }

    #[test]
    fn an_answer_is_what_the_dialog_takes() {
        let info = parse(FileChooserKind::Open, String::new(), HashMap::new()).unwrap();
        assert!(check_answer(&info, 1).is_ok());
        assert!(check_answer(&info, 0).is_err());
        assert_eq!(
            check_answer(&info, 2).unwrap_err(),
            "the dialog takes one file, not 2"
        );
    }
}
