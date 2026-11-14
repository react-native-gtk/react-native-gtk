//! The app's accessibility tree, as data: each object as assistive
//! technologies such as Orca read it over AT-SPI, with its ref, and what the
//! app announced. `tree` replies with it, and text.rs renders the tests'
//! references from it.

use serde::{Serialize, Serializer};

/// An object of the tree: its role and name as AT-SPI says them, what it
/// says of itself, and its children, in order. What it doesn't have, such as
/// a description, or text for an object that has none, is left out.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Node {
    /// What names the object for as long as it lives, in this launch.
    #[serde(rename = "ref")]
    pub reference: NodeRef,
    /// Its role's name, as `button`, `label` or `text box`.
    pub role: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<State>>", optional))]
    pub states: Vec<State>,
    /// The text a text box shows while it's empty.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub placeholder: Option<String>,
    /// Its text, for an object that has text, such as a label or a text box.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub text: Option<Text>,
    /// Its value, for an object that has one, such as a slider.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub value: Option<Value>,
    /// What assistive technologies can do with it, by the names its actions
    /// have, as `view.activate`. None for an object that has no actions.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub actions: Option<Vec<String>>,
    /// How it relates to other objects, in the order AT-SPI gives.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<Relation>>", optional))]
    pub relations: Vec<Relation>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<Node>>", optional))]
    pub children: Vec<Node>,
    /// Where the object is on the bus, which its ref stands for.
    #[serde(skip)]
    #[cfg_attr(test, ts(skip))]
    pub object: Object,
}

/// An object on the accessibility bus: the connection that has it, and its
/// path there.
#[derive(Debug, Clone, Default, PartialEq, Eq, Hash)]
pub struct Object {
    pub bus_name: String,
    pub path: String,
}

/// What names an object of the tree, as `e1`, `e2`: numbered in the order
/// trees first showed them, from the launch's start, and never given to
/// another.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[cfg_attr(test, derive(ts_rs::TS), ts(type = "`e${number}`"))]
pub struct NodeRef(pub u32);

impl std::fmt::Display for NodeRef {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "e{}", self.0)
    }
}

impl Serialize for NodeRef {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

/// A state an object is in, of those that say what a person can do with it
/// and how it shows. `insensitive` is AT-SPI's `sensitive` left out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum State {
    Insensitive,
    Focusable,
    Focused,
    Checked,
    Indeterminate,
    Pressed,
    Selected,
    Expanded,
    Busy,
    Editable,
    ReadOnly,
    MultiLine,
    Modal,
}

impl State {
    /// The states an object can be in, but `insensitive`, in the order they
    /// are given, with AT-SPI's number for each (`AtspiStateType`).
    pub const SET: [(State, u32); 12] = [
        (State::Focusable, 11),
        (State::Focused, 12),
        (State::Checked, 4),
        (State::Indeterminate, 32),
        (State::Pressed, 20),
        (State::Selected, 23),
        (State::Expanded, 10),
        (State::Busy, 3),
        (State::Editable, 7),
        (State::ReadOnly, 43),
        (State::MultiLine, 17),
        (State::Modal, 16),
    ];
    /// AT-SPI's number for `sensitive`.
    pub const SENSITIVE: u32 = 24;

    /// Its name, as AT-SPI writes it.
    pub fn name(self) -> &'static str {
        match self {
            State::Insensitive => "insensitive",
            State::Focusable => "focusable",
            State::Focused => "focused",
            State::Checked => "checked",
            State::Indeterminate => "indeterminate",
            State::Pressed => "pressed",
            State::Selected => "selected",
            State::Expanded => "expanded",
            State::Busy => "busy",
            State::Editable => "editable",
            State::ReadOnly => "read-only",
            State::MultiLine => "multi-line",
            State::Modal => "modal",
        }
    }
}

/// An object's text: all of it, what of it is selected, and where the caret
/// is, in characters, with the word it is at once it has moved from the
/// start.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Text {
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub selection: Option<Selection>,
    pub caret: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub word_at_caret: Option<String>,
}

/// What of a text is selected: from `start` to `end`, in characters.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Selection {
    pub start: i32,
    pub end: i32,
    pub text: String,
}

/// An object's value, in its range, and the text it is said as, if the app
/// gives one, as `80%`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Value {
    pub current: f64,
    pub minimum: f64,
    pub maximum: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub text: Option<String>,
}

/// How an object relates to others: the objects that label it, that it
/// labels, or that describe it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Relation {
    pub kind: RelationKind,
    pub targets: Vec<RelationTarget>,
}

/// What a relation is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum RelationKind {
    LabelledBy,
    LabelFor,
    DescribedBy,
}

impl RelationKind {
    /// The kinds of relation there are, with AT-SPI's number for each
    /// (`AtspiRelationType`).
    pub const ALL: [(RelationKind, u32); 3] = [
        (RelationKind::LabelledBy, 2),
        (RelationKind::LabelFor, 1),
        (RelationKind::DescribedBy, 18),
    ];

    /// Its name, as AT-SPI writes it.
    pub fn name(self) -> &'static str {
        match self {
            RelationKind::LabelledBy => "labelled-by",
            RelationKind::LabelFor => "label-for",
            RelationKind::DescribedBy => "described-by",
        }
    }
}

/// An object a relation points at, by its ref, with its name.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RelationTarget {
    #[serde(rename = "ref")]
    pub reference: NodeRef,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub name: Option<String>,
    #[serde(skip)]
    #[cfg_attr(test, ts(skip))]
    pub object: Object,
}

/// What the app announced, as a screen reader says it: politely, once it has
/// said what it was saying, or at once.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Announcement {
    pub politeness: Politeness,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Politeness {
    Polite,
    Assertive,
}

/// The app's tree, from its application object, what it announced since it
/// started, in order, and the cursor it shows under the pointer, as `cursor`
/// says it, which a screen reader's user doesn't see but a person does.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct AccessibilityTree {
    pub application: Node,
    pub announcements: Vec<Announcement>,
    pub cursor: Option<String>,
}

/// The refs a launch has given, to the objects they stand for.
#[derive(Debug, Default)]
pub struct Refs {
    refs: std::collections::HashMap<Object, NodeRef>,
}

impl Refs {
    /// Gives each object of `node`'s tree, and each its relations point at,
    /// its ref: the one it had, or the next, in the order the tree shows
    /// them.
    pub fn assign(&mut self, node: &mut Node) {
        node.reference = self.of(&node.object);
        for relation in &mut node.relations {
            for target in &mut relation.targets {
                target.reference = self.of(&target.object);
            }
        }
        for child in &mut node.children {
            self.assign(child);
        }
    }

    fn of(&mut self, object: &Object) -> NodeRef {
        let next = NodeRef(u32::try_from(self.refs.len()).unwrap_or(u32::MAX) + 1);
        *self.refs.entry(object.clone()).or_insert(next)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn node(path: &str, children: Vec<Node>) -> Node {
        Node {
            reference: NodeRef(0),
            role: "generic".into(),
            name: None,
            description: None,
            states: Vec::new(),
            placeholder: None,
            text: None,
            value: None,
            actions: None,
            relations: Vec::new(),
            children,
            object: Object {
                bus_name: ":1.2".into(),
                path: path.into(),
            },
        }
    }

    #[test]
    fn refs_are_given_in_the_order_trees_show_objects_and_kept() {
        let mut refs = Refs::default();
        let mut label = node("/label", Vec::new());
        let entry = node("/entry", Vec::new());
        label.relations.push(Relation {
            kind: RelationKind::LabelFor,
            targets: vec![RelationTarget {
                reference: NodeRef(0),
                name: None,
                object: entry.object.clone(),
            }],
        });
        let mut first = node("/root", vec![label, entry]);
        refs.assign(&mut first);
        let shown = |tree: &Node| -> Vec<String> {
            tree.children
                .iter()
                .map(|child| child.reference.to_string())
                .collect()
        };
        assert_eq!(first.reference, NodeRef(1));
        assert_eq!(shown(&first), ["e2", "e3"]);
        assert_eq!(
            first.children[0].relations[0].targets[0].reference,
            NodeRef(3)
        );
        // The label has gone, and a button came: the others keep theirs.
        let mut second = node(
            "/root",
            vec![node("/button", Vec::new()), node("/entry", Vec::new())],
        );
        refs.assign(&mut second);
        assert_eq!(second.reference, NodeRef(1));
        assert_eq!(shown(&second), ["e4", "e3"]);
        assert_eq!(
            serde_json::to_value(&second.children[0]).unwrap()["ref"],
            "e4"
        );
    }
}
