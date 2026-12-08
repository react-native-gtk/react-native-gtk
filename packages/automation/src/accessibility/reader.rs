//! Reads the app's tree over AT-SPI, as Orca reads it: each object's role,
//! name, description, states, placeholder, text, value, actions and
//! relations, then its children's. An object's calls are made together,
//! and so are its children's, so a tree takes about as many round trips as
//! it is deep. What an object doesn't answer it is read without.

use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;

use futures_util::future::join_all;
use futures_util::join;
use serde::de::DeserializeOwned;
use zbus::{Connection, DynamicType, OwnedObjectPath, OwnedVariant};

use super::tree::{
    Node, NodeRef, Object, Relation, RelationKind, RelationTarget, Selection, State, Text, Value,
};

const ACCESSIBLE: &str = "org.a11y.atspi.Accessible";
const TEXT: &str = "org.a11y.atspi.Text";
const VALUE: &str = "org.a11y.atspi.Value";
const ACTION: &str = "org.a11y.atspi.Action";
const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
/// The registry, whose root's children are the apps on the bus.
const REGISTRY: &str = "org.a11y.atspi.Registry";
const ROOT_PATH: &str = "/org/a11y/atspi/accessible/root";
/// AT-SPI's granularity for words (`AtspiTextGranularity`).
const GRANULARITY_WORD: u32 = 1;

/// Reads the tree of the app process `pid` started, or says why it can't.
///
/// # Errors
///
/// If the app isn't on the bus.
pub async fn read_tree(connection: &Connection, pid: u32) -> Result<Node, String> {
    let application = find_application(connection, pid).await?;
    Ok(read_node(connection, application).await)
}

/// The app's application object: the one app the registry has, or of those
/// it has, the one from `pid`'s process or its process group.
async fn find_application(connection: &Connection, pid: u32) -> Result<Object, String> {
    let root = Object {
        bus_name: REGISTRY.to_owned(),
        path: ROOT_PATH.to_owned(),
    };
    let apps = children(connection, &root).await;
    if let [app] = apps.as_slice() {
        return Ok(app.clone());
    }
    let pids = join_all(apps.iter().map(|app| async move {
        call::<_, u32>(
            connection,
            &Object {
                bus_name: "org.freedesktop.DBus".to_owned(),
                path: "/org/freedesktop/DBus".to_owned(),
            },
            "org.freedesktop.DBus",
            "GetConnectionUnixProcessID",
            &(app.bus_name.as_str(),),
        )
        .await
    }))
    .await;
    apps.into_iter()
        .zip(pids)
        .find(|(_, owner)| owner.is_some_and(|owner| is_of_app(owner, pid)))
        .map(|(app, _)| app)
        .ok_or_else(|| "the app is not on the accessibility bus".to_owned())
}

/// Whether process `owner` is the app's, process `pid`, the leader of its
/// process group.
fn is_of_app(owner: u32, pid: u32) -> bool {
    owner == pid
        || i32::try_from(owner)
            .ok()
            .and_then(rustix::process::Pid::from_raw)
            .and_then(|owner| rustix::process::getpgid(Some(owner)).ok())
            .is_some_and(|group| u32::try_from(group.as_raw_nonzero().get()) == Ok(pid))
}

/// Reads `object` and its children. Their refs are given once the whole
/// tree is read (tree.rs).
fn read_node<'r>(
    connection: &'r Connection,
    object: Object,
) -> Pin<Box<dyn Future<Output = Node> + 'r>> {
    Box::pin(async move {
        let (role, name, description, states, attributes, interfaces, relations, children) = join!(
            call::<_, String>(connection, &object, ACCESSIBLE, "GetRoleName", &()),
            string_property(connection, &object, ACCESSIBLE, "Name"),
            string_property(connection, &object, ACCESSIBLE, "Description"),
            call::<_, Vec<u32>>(connection, &object, ACCESSIBLE, "GetState", &()),
            call::<_, HashMap<String, String>>(
                connection,
                &object,
                ACCESSIBLE,
                "GetAttributes",
                &()
            ),
            call::<_, Vec<String>>(connection, &object, ACCESSIBLE, "GetInterfaces", &()),
            relations(connection, &object),
            children(connection, &object),
        );
        let interfaces = interfaces.unwrap_or_default();
        let has = |interface: &str| interfaces.iter().any(|each| each == interface);
        let (text, value, actions, children) = join!(
            async {
                if has(TEXT) {
                    Some(text(connection, &object).await)
                } else {
                    None
                }
            },
            async {
                if has(VALUE) {
                    Some(value(connection, &object).await)
                } else {
                    None
                }
            },
            async {
                if has(ACTION) {
                    Some(actions(connection, &object).await)
                } else {
                    None
                }
            },
            join_all(
                children
                    .into_iter()
                    .map(|child| read_node(connection, child))
            ),
        );
        Node {
            reference: NodeRef(0),
            role: role.unwrap_or_default(),
            name: non_empty(name),
            description: non_empty(description),
            states: states.map(|bits| shown_states(&bits)).unwrap_or_default(),
            placeholder: attributes
                .and_then(|mut attributes| non_empty(attributes.remove("placeholder-text"))),
            text,
            value,
            actions,
            relations,
            children,
            object,
        }
    })
}

fn non_empty(text: Option<String>) -> Option<String> {
    text.filter(|text| !text.is_empty())
}

/// The states AT-SPI's bits say, in its order: `insensitive` where
/// `sensitive` isn't set.
fn shown_states(bits: &[u32]) -> Vec<State> {
    let is_set = |state: u32| {
        bits.get(state as usize / 32)
            .is_some_and(|word| word & (1 << (state % 32)) != 0)
    };
    State::ALL
        .iter()
        .filter(|&&(state, number)| is_set(number) != (state == State::Insensitive))
        .map(|&(state, _)| state)
        .collect()
}

async fn children(connection: &Connection, object: &Object) -> Vec<Object> {
    call::<_, Vec<(String, OwnedObjectPath)>>(connection, object, ACCESSIBLE, "GetChildren", &())
        .await
        .unwrap_or_default()
        .into_iter()
        .map(|(bus_name, path)| Object {
            bus_name,
            path: path.as_str().to_owned(),
        })
        .collect()
}

/// The object's text, with what of it is selected, and the word the caret
/// is at once it has moved.
async fn text(connection: &Connection, object: &Object) -> Text {
    let (content, selection, caret) = join!(
        call::<_, String>(connection, object, TEXT, "GetText", &(0_i32, -1_i32)),
        call::<_, (i32, i32)>(connection, object, TEXT, "GetSelection", &(0_i32,)),
        property::<i32>(connection, object, TEXT, "CaretOffset"),
    );
    let caret = caret.unwrap_or(0);
    let (selected, word) = join!(
        async {
            match selection {
                Some((start, end)) if end > start => {
                    let text =
                        call::<_, String>(connection, object, TEXT, "GetText", &(start, end))
                            .await
                            .unwrap_or_default();
                    Some(Selection { start, end, text })
                }
                _ => None,
            }
        },
        async {
            if caret > 0 {
                call::<_, (String, i32, i32)>(
                    connection,
                    object,
                    TEXT,
                    "GetStringAtOffset",
                    &(caret, GRANULARITY_WORD),
                )
                .await
                .and_then(|(word, _, _)| non_empty(Some(word)))
            } else {
                None
            }
        },
    );
    Text {
        content: content.unwrap_or_default(),
        selection: selected,
        caret,
        word_at_caret: word,
    }
}

async fn value(connection: &Connection, object: &Object) -> Value {
    let (current, minimum, maximum, text) = join!(
        property::<f64>(connection, object, VALUE, "CurrentValue"),
        property::<f64>(connection, object, VALUE, "MinimumValue"),
        property::<f64>(connection, object, VALUE, "MaximumValue"),
        string_property(connection, object, VALUE, "Text"),
    );
    Value {
        current: current.unwrap_or(0.0),
        minimum: minimum.unwrap_or(0.0),
        maximum: maximum.unwrap_or(0.0),
        text: non_empty(text),
    }
}

async fn actions(connection: &Connection, object: &Object) -> Vec<String> {
    call::<_, Vec<(String, String, String)>>(connection, object, ACTION, "GetActions", &())
        .await
        .unwrap_or_default()
        .into_iter()
        .map(|(name, _, _)| name)
        .collect()
}

/// The object's relations of the kinds `RelationKind` has, in AT-SPI's
/// order, with each target's name.
async fn relations(connection: &Connection, object: &Object) -> Vec<Relation> {
    let set = call::<_, Vec<(u32, Vec<(String, OwnedObjectPath)>)>>(
        connection,
        object,
        ACCESSIBLE,
        "GetRelationSet",
        &(),
    )
    .await
    .unwrap_or_default();
    join_all(set.into_iter().filter_map(|(number, targets)| {
        let (kind, _) = RelationKind::ALL.iter().find(|(_, each)| *each == number)?;
        Some(async move {
            let targets = join_all(targets.into_iter().map(|(bus_name, path)| async move {
                let object = Object {
                    bus_name,
                    path: path.as_str().to_owned(),
                };
                RelationTarget {
                    reference: NodeRef(0),
                    name: non_empty(string_property(connection, &object, ACCESSIBLE, "Name").await),
                    object,
                }
            }))
            .await;
            Relation {
                kind: *kind,
                targets,
            }
        })
    }))
    .await
}

/// Calls `method` of `interface` on `object`, and reads its reply, or
/// returns None.
async fn call<B, R>(
    connection: &Connection,
    object: &Object,
    interface: &str,
    method: &str,
    body: &B,
) -> Option<R>
where
    B: serde::Serialize + DynamicType,
    R: DeserializeOwned + zbus::Type,
{
    let reply = connection
        .call_method(
            Some(object.bus_name.as_str()),
            object.path.as_str(),
            Some(interface),
            method,
            body,
        )
        .await
        .ok()?;
    reply.body().deserialize::<R>().ok()
}

/// A property's value, or None.
async fn property<T: TryFrom<OwnedVariant>>(
    connection: &Connection,
    object: &Object,
    interface: &str,
    name: &str,
) -> Option<T> {
    let value: OwnedVariant =
        call(connection, object, PROPERTIES, "Get", &(interface, name)).await?;
    T::try_from(value).ok()
}

async fn string_property(
    connection: &Connection,
    object: &Object,
    interface: &str,
    name: &str,
) -> Option<String> {
    property::<String>(connection, object, interface, name).await
}
