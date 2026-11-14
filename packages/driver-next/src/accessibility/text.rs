//! The tree as the tests' references write it: a line for each object,
//! indented two spaces below its parent, with its role, name, description,
//! states, placeholder, text, value, actions and relations, then what the app
//! announced, if anything, and the cursor under the pointer, unless it is
//! the default one or the pointer is over none of the app's surfaces.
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
    if let Some(cursor) = tree.cursor.as_deref().filter(|cursor| *cursor != "default") {
        let _ = write!(out, "\npointer cursor: {cursor}\n");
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
            format_g(value.current),
            format_g(value.minimum),
            format_g(value.maximum)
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

/// A number as C's `%g` writes it: 6 significant digits, without trailing
/// zeros, in exponent form below 10⁻⁴ or from 10⁶.
fn format_g(value: f64) -> String {
    const PRECISION: i32 = 6;
    if value.is_nan() {
        return if value.is_sign_negative() {
            "-nan"
        } else {
            "nan"
        }
        .to_owned();
    }
    if value.is_infinite() {
        return if value < 0.0 { "-inf" } else { "inf" }.to_owned();
    }
    if value == 0.0 {
        return if value.is_sign_negative() { "-0" } else { "0" }.to_owned();
    }
    // The exponent once rounded to the precision, as 9.999995 becomes 10.
    let scientific = format!("{:.*e}", (PRECISION - 1).unsigned_abs() as usize, value);
    let (mantissa, exponent) = scientific.split_once('e').expect("Rust writes an exponent");
    let exponent: i32 = exponent.parse().expect("the exponent is a number");
    if (-4..PRECISION).contains(&exponent) {
        let decimals = usize::try_from(PRECISION - 1 - exponent).unwrap_or(0);
        without_trailing_zeros(&format!("{value:.decimals$}")).to_owned()
    } else {
        let sign = if exponent < 0 { '-' } else { '+' };
        format!(
            "{}e{sign}{:02}",
            without_trailing_zeros(mantissa),
            exponent.unsigned_abs()
        )
    }
}

fn without_trailing_zeros(number: &str) -> &str {
    if number.contains('.') {
        number.trim_end_matches('0').trim_end_matches('.')
    } else {
        number
    }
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
    fn numbers_are_written_as_c_writes_them() {
        for (value, expected) in [
            (3.0, "3"),
            (0.0, "0"),
            (-0.0, "-0"),
            (10.0, "10"),
            (0.5, "0.5"),
            (1.0 / 3.0, "0.333333"),
            (100_000.0, "100000"),
            (1_000_000.0, "1e+06"),
            (1_234_567.0, "1.23457e+06"),
            (999_999.5, "1e+06"),
            (0.0001, "0.0001"),
            (0.000_012_5, "1.25e-05"),
            (-2.5, "-2.5"),
            (9.999_995, "10"),
            (f64::INFINITY, "inf"),
        ] {
            assert_eq!(format_g(value), expected, "{value}");
        }
    }

    #[test]
    fn a_tree_is_written_as_the_references_are() {
        let mut slider = node("slider", Some("Volume"));
        slider.value = Some(Value {
            current: 3.0,
            minimum: 0.0,
            maximum: 10.0,
            text: None,
        });
        slider.actions = Some(vec!["view.increment".into(), "view.decrement".into()]);
        slider.children.push(node("label", Some("Volume 3")));
        let mut entry = node("text box", Some("Your name"));
        entry.states = vec![State::Focusable, State::Editable];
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
            cursor: Some("text".into()),
        };
        assert_eq!(
            render(&tree),
            "application \"host-tests\" description=\"Accessibility\" [insensitive]\n\
             \x20 slider \"Volume\" value=3 [0, 10] actions=view.increment,view.decrement\n\
             \x20   label \"Volume 3\"\n\
             \x20 text box \"Your name\" [focusable, editable] placeholder=\"Name\" \
             text=\"Ada \\\"L\\\"\" selected=\"Ada\" word-at-caret=\"Ada \" \
             actions=clipboard.copy labelled-by=\"Your name\"\n\
             \x20 label \"Line\\none\"\n\
             \x20 generic\n\
             \n\
             announcements:\n\
             \x20 polite \"Saved\"\n\
             \x20 assertive \"Failed\"\n\
             \n\
             pointer cursor: text\n"
        );
    }
}
