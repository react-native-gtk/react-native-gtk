//! The tree as the tests' references write it: a line for each object,
//! indented two spaces below its parent, with its role, name, description,
//! states, placeholder, text, value, actions and relations, then what the app
//! announced, if anything.
//!
//! What would differ between two runs of the same app is left out: the
//! refs, and `clipboard.paste`, which a text box offers or not as the
//! display's clipboard holds something.

use std::fmt::Write;

use super::tree::{AccessibilityTree, Node, Politeness};

/// The tree in the references' format.
pub fn render(tree: &AccessibilityTree) -> String {
    let mut out = String::new();
    render_node(&mut out, &tree.application, 0);
    if !tree.announcements.is_empty() {
        out.push_str("\nannouncements:\n");
        for announcement in &tree.announcements {
            out.push_str(match announcement.politeness {
                Politeness::Polite => "  polite ",
                Politeness::Assertive => "  assertive ",
            });
            push_quoted(&mut out, &announcement.text);
            out.push('\n');
        }
    }
    out
}

fn render_node(out: &mut String, node: &Node, depth: usize) {
    for _ in 0..depth {
        out.push_str("  ");
    }
    out.push_str(&node.role);
    push_field(out, "", node.name.as_deref());
    push_field(out, "description=", node.description.as_deref());
    if !node.states.is_empty() {
        out.push_str(" [");
        for (index, state) in node.states.iter().enumerate() {
            if index > 0 {
                out.push_str(", ");
            }
            out.push_str(state.name());
        }
        out.push(']');
    }
    push_field(out, "placeholder=", node.placeholder.as_deref());
    if let Some(text) = &node.text {
        // A label's text is its name.
        if Some(text.content.as_str()) != node.name.as_deref() {
            push_field(out, "text=", Some(&text.content));
        }
        push_field(
            out,
            "selected=",
            text.selection
                .as_ref()
                .map(|selection| selection.text.as_str()),
        );
        push_field(out, "word-at-caret=", text.word_at_caret.as_deref());
    }
    if let Some(value) = &node.value {
        let _ = write!(
            out,
            " value={} [{}, {}]",
            value.current, value.minimum, value.maximum
        );
        push_field(out, "value-text=", value.text.as_deref());
    }
    let actions = node
        .actions
        .iter()
        .flatten()
        .filter(|action| *action != "clipboard.paste");
    for (index, action) in actions.enumerate() {
        out.push_str(if index == 0 { " actions=" } else { "," });
        out.push_str(action);
    }
    for relation in &node.relations {
        let label = format!("{}=", relation.kind.name());
        for target in &relation.targets {
            push_field(out, &label, target.name.as_deref());
        }
    }
    out.push('\n');
    for child in &node.children {
        render_node(out, child, depth + 1);
    }
}

/// Appends ` <label>"<value>"`, unless `value` is empty or missing.
fn push_field(out: &mut String, label: &str, value: Option<&str>) {
    if let Some(value) = value.filter(|value| !value.is_empty()) {
        out.push(' ');
        out.push_str(label);
        push_quoted(out, value);
    }
}

/// Appends `value` in quotes, with its quotes, backslashes and newlines
/// escaped.
fn push_quoted(out: &mut String, value: &str) {
    out.push('"');
    for character in value.chars() {
        match character {
            '\n' => out.push_str("\\n"),
            '"' | '\\' => {
                out.push('\\');
                out.push(character);
            }
            _ => out.push(character),
        }
    }
    out.push('"');
}

#[cfg(test)]
mod tests {
    use super::super::tree::{
        Announcement, Node, NodeRef, Object, Relation, RelationKind, RelationTarget, Selection,
        State, Text, Value,
    };
    use super::*;

    fn node(role: &str, name: Option<&str>) -> Node {
        Node {
            reference: NodeRef(0),
            role: role.to_owned(),
            name: name.map(str::to_owned),
            description: None,
            states: Vec::new(),
            placeholder: None,
            text: None,
            value: None,
            actions: None,
            relations: Vec::new(),
            children: Vec::new(),
            object: Object::default(),
        }
    }

    #[test]
    fn a_tree_is_written_as_the_references_are() {
        let mut slider = node("slider", Some("Volume"));
        slider.value = Some(Value {
            current: 3.0,
            minimum: 0.0,
            maximum: 0.5,
            text: None,
        });
        slider.actions = Some(vec!["view.increment".into(), "view.decrement".into()]);
        slider.children.push(node("label", Some("Volume 3")));
        let mut entry = node("text box", Some("Your name"));
        entry.states = vec![State::Editable, State::Focusable];
        entry.placeholder = Some("Name".into());
        entry.text = Some(Text {
            content: "Ada \"L\"".into(),
            selection: Some(Selection {
                start: 0,
                end: 3,
                text: "Ada".into(),
            }),
            caret: 3,
            word_at_caret: Some("Ada ".into()),
        });
        entry.actions = Some(vec!["clipboard.copy".into(), "clipboard.paste".into()]);
        entry.relations.push(Relation {
            kind: RelationKind::LabelledBy,
            targets: vec![RelationTarget {
                reference: NodeRef(0),
                name: Some("Your name".into()),
                object: Object::default(),
            }],
        });
        let mut label = node("label", Some("Line\none"));
        label.text = Some(Text {
            content: "Line\none".into(),
            selection: None,
            caret: 0,
            word_at_caret: None,
        });
        let mut application = node("application", Some("host-tests"));
        application.description = Some("Accessibility".into());
        application.states = vec![State::Insensitive];
        application.children = vec![slider, entry, label, node("generic", None)];
        let tree = AccessibilityTree {
            application,
            announcements: vec![
                Announcement {
                    politeness: Politeness::Polite,
                    text: "Saved".into(),
                },
                Announcement {
                    politeness: Politeness::Assertive,
                    text: "Failed".into(),
                },
            ],
        };
        assert_eq!(
            render(&tree),
            "application \"host-tests\" description=\"Accessibility\" [insensitive]\n\
             \x20 slider \"Volume\" value=3 [0, 0.5] actions=view.increment,view.decrement\n\
             \x20   label \"Volume 3\"\n\
             \x20 text box \"Your name\" [editable, focusable] placeholder=\"Name\" \
             text=\"Ada \\\"L\\\"\" selected=\"Ada\" word-at-caret=\"Ada \" \
             actions=clipboard.copy labelled-by=\"Your name\"\n\
             \x20 label \"Line\\none\"\n\
             \x20 generic\n\
             \n\
             announcements:\n\
             \x20 polite \"Saved\"\n\
             \x20 assertive \"Failed\"\n"
        );
    }
}
