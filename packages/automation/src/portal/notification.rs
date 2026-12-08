//! The Notification portal, version 2: what the app shows, kept as the
//! desktop's list of notifications, which the automation tool reads and presses
//! (mod.rs).

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};

use zbus::message::Header;
use zbus::{Connection, OwnedVariant, interface};

use super::PortalError;
use crate::protocol::{
    NotificationAction, NotificationButton, NotificationInfo, NotificationPriority,
};

/// The portal's version: buttons' and the default action's targets.
const VERSION: u32 = 2;

/// A notification shown: the app's connection, which sent it, the name it
/// owns, as the desktop knows the app, the notification as the protocol
/// says it, and its actions' targets, the default action's first.
pub struct Shown {
    pub sender: String,
    pub app_id: String,
    pub info: NotificationInfo,
    pub default_target: Option<OwnedVariant>,
    pub button_targets: Vec<Option<OwnedVariant>>,
}

/// The notifications shown, in the order they first showed.
#[derive(Clone, Default)]
pub struct List(Arc<Mutex<Vec<Shown>>>);

impl List {
    pub fn lock(&self) -> MutexGuard<'_, Vec<Shown>> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// The notifications, as the protocol says them.
    pub fn infos(&self) -> Vec<NotificationInfo> {
        self.lock().iter().map(|shown| shown.info.clone()).collect()
    }
}

pub struct Notification {
    pub list: List,
}

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.Notification", spawn = false)]
impl Notification {
    /// Shows a notification, or replaces the one of the app with the same
    /// id, where it is in the list.
    async fn add_notification(
        &self,
        id: String,
        notification: HashMap<String, OwnedVariant>,
        #[zbus(header)] header: Header<'_>,
        #[zbus(connection)] connection: &Connection,
    ) -> Result<(), PortalError> {
        let sender = sender(&header)?;
        let app_id = app_id(connection, &sender).await?;
        let (info, default_target, button_targets) =
            parse(id, notification).map_err(PortalError::InvalidArgument)?;
        let shown = Shown {
            sender,
            app_id,
            info,
            default_target,
            button_targets,
        };
        let mut list = self.list.lock();
        match list
            .iter_mut()
            .find(|each| each.app_id == shown.app_id && each.info.id == shown.info.id)
        {
            Some(each) => *each = shown,
            None => list.push(shown),
        }
        Ok(())
    }

    /// Withdraws the app's notification with the id, if it shows.
    fn remove_notification(
        &self,
        id: &str,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), PortalError> {
        let sender = sender(&header)?;
        self.list
            .lock()
            .retain(|each| !(each.sender == sender && each.info.id == id));
        Ok(())
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        VERSION
    }

    /// The options the desktop supports beyond the portal's own: none.
    #[zbus(property)]
    fn supported_options(&self) -> HashMap<String, OwnedVariant> {
        HashMap::new()
    }
}

fn sender(header: &Header<'_>) -> Result<String, PortalError> {
    header
        .sender()
        .map(ToString::to_string)
        .ok_or_else(|| PortalError::InvalidArgument("the call has no sender".to_owned()))
}

/// The name the connection `sender` owns on the bus, as a `GApplication`
/// owns its ID, by which the desktop knows the app and activates its
/// actions.
pub async fn app_id(connection: &Connection, sender: &str) -> Result<String, PortalError> {
    let names: Vec<String> = bus_call(connection, "ListNames", &()).await?;
    for name in names.into_iter().filter(|name| !name.starts_with(':')) {
        let owner: Result<String, _> = bus_call(connection, "GetNameOwner", &name).await;
        if owner.is_ok_and(|owner| owner == sender) {
            return Ok(name);
        }
    }
    Err(PortalError::NotAllowed(
        "the app owns no name on the bus, as a GApplication owns its ID, so the desktop doesn't \
         know it"
            .to_owned(),
    ))
}

/// Calls the bus's own `method`.
pub async fn bus_call<R>(
    connection: &Connection,
    method: &str,
    body: &(impl serde::Serialize + zbus::wire::DynamicType),
) -> zbus::Result<R>
where
    R: for<'d> serde::Deserialize<'d> + zbus::wire::Type,
{
    connection
        .call_method(
            Some("org.freedesktop.DBus"),
            "/org/freedesktop/DBus",
            Some("org.freedesktop.DBus"),
            method,
            body,
        )
        .await?
        .body()
        .deserialize()
}

type Parsed = (
    NotificationInfo,
    Option<OwnedVariant>,
    Vec<Option<OwnedVariant>>,
);

/// Reads a notification as the portal takes it, refusing what it doesn't:
/// a notification without a title, an unknown priority, a button without a
/// label or an action, a key of the wrong type, and the keys the automation tool's
/// portal doesn't show, which a desktop may, so a test doesn't pass on what
/// no one checked.
fn parse(id: String, mut notification: HashMap<String, OwnedVariant>) -> Result<Parsed, String> {
    let title = take_string(&mut notification, "title")?
        .ok_or_else(|| "a notification needs a title".to_owned())?;
    let body = take_string(&mut notification, "body")?;
    let priority = match take_string(&mut notification, "priority")?.as_deref() {
        None | Some("normal") => NotificationPriority::Normal,
        Some("low") => NotificationPriority::Low,
        Some("high") => NotificationPriority::High,
        Some("urgent") => NotificationPriority::Urgent,
        Some(other) => {
            return Err(format!(
                "\"{other}\" is no priority: it is low, normal, high or urgent"
            ));
        }
    };
    let default_name = take_string(&mut notification, "default-action")?;
    let default_target = notification.remove("default-action-target");
    if default_target.is_some() && default_name.is_none() {
        return Err("a default-action-target needs a default-action".to_owned());
    }
    let mut buttons = Vec::new();
    let mut button_targets = Vec::new();
    if let Some(value) = notification.remove("buttons") {
        let list = Vec::<HashMap<String, OwnedVariant>>::try_from(value)
            .map_err(|_| "`buttons` must be aa{sv}".to_owned())?;
        for mut button in list {
            let label = take_string(&mut button, "label")?
                .ok_or_else(|| "a button needs a label".to_owned())?;
            let name = take_string(&mut button, "action")?
                .ok_or_else(|| format!("the button \"{label}\" needs an action"))?;
            let target = button.remove("target");
            refuse_others(&button, "a button")?;
            buttons.push(NotificationButton {
                label,
                action: action(name, target.as_ref()),
            });
            button_targets.push(target);
        }
    }
    refuse_others(&notification, "a notification")?;
    let info = NotificationInfo {
        id,
        title,
        body,
        priority,
        default_action: default_name.map(|name| action(name, default_target.as_ref())),
        buttons,
    };
    Ok((info, default_target, button_targets))
}

fn action(name: String, target: Option<&OwnedVariant>) -> NotificationAction {
    NotificationAction {
        name,
        target: target.map(|target| (**target).to_string()),
    }
}

fn take_string(
    dict: &mut HashMap<String, OwnedVariant>,
    key: &str,
) -> Result<Option<String>, String> {
    dict.remove(key)
        .map(|value| String::try_from(value).map_err(|_| format!("`{key}` must be a string")))
        .transpose()
}

fn refuse_others(dict: &HashMap<String, OwnedVariant>, what: &str) -> Result<(), String> {
    let mut keys: Vec<&String> = dict.keys().collect();
    keys.sort();
    match keys.first() {
        Some(key) => Err(format!(
            "the automation tool's desktop doesn't show `{key}` on {what} yet"
        )),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use zbus::wire::Variant;

    use super::*;

    fn dict(entries: Vec<(&str, Variant<'static>)>) -> HashMap<String, OwnedVariant> {
        entries
            .into_iter()
            .map(|(key, value)| (key.to_owned(), OwnedVariant::try_from(value).unwrap()))
            .collect()
    }

    #[test]
    fn a_notification_is_read_with_its_actions_targets() {
        let button = dict(vec![
            ("label", Variant::from("Mark as read")),
            ("action", Variant::from("app.read")),
            ("target", Variant::from("chat-42")),
        ]);
        let notification = dict(vec![
            ("title", Variant::from("Ada")),
            ("priority", Variant::from("high")),
            ("default-action", Variant::from("app.open")),
            ("buttons", Variant::from(vec![button])),
        ]);
        let (info, default_target, targets) = parse("chat-42".to_owned(), notification).unwrap();
        assert_eq!(info.title, "Ada");
        assert_eq!(info.priority, NotificationPriority::High);
        assert_eq!(info.default_action.unwrap().target, None);
        assert!(default_target.is_none());
        assert_eq!(
            info.buttons[0].action.target.as_deref(),
            Some("\"chat-42\"")
        );
        assert_eq!(targets.len(), 1);
    }

    #[test]
    fn what_the_portal_refuses_is_said() {
        let refused = |entries| parse("n".to_owned(), dict(entries)).unwrap_err();
        assert_eq!(refused(vec![]), "a notification needs a title");
        assert!(refused(vec![("title", Variant::from(1))]).contains("must be a string"));
        assert!(
            refused(vec![
                ("title", Variant::from("t")),
                ("priority", Variant::from("loud"))
            ])
            .contains("is no priority")
        );
        assert!(
            refused(vec![
                ("title", Variant::from("t")),
                ("icon", Variant::from("x"))
            ])
            .contains("`icon`")
        );
    }
}
