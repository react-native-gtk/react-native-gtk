//! GNOME's settings as a new session has them: the defaults of the schemas
//! GNOME's portal answers the Settings portal with (xdg-desktop-portal-gnome's
//! list), read from `GLib`'s compiled schemas where `GSettings` finds them,
//! with their vendors' overrides, which are compiled in.

use std::collections::BTreeMap;
use std::path::PathBuf;

use zbus::OwnedVariant;
use zbus::wire::Str;

/// Each namespace's settings, by key.
pub type Namespaces = BTreeMap<String, BTreeMap<String, OwnedVariant>>;

/// The schemas GNOME's portal answers with.
const SCHEMAS: &[&str] = &[
    "org.gnome.desktop.a11y",
    "org.gnome.desktop.a11y.interface",
    "org.gnome.desktop.calendar",
    "org.gnome.desktop.input-sources",
    "org.gnome.desktop.interface",
    "org.gnome.desktop.peripherals.mouse",
    "org.gnome.desktop.privacy",
    "org.gnome.desktop.sound",
    "org.gnome.desktop.wm.preferences",
    "org.gnome.settings-daemon.plugins.xsettings",
];

/// The defaults of GNOME's schemas, each from the first directory that has
/// it, in `GSettings`' order. A schema none has is left out, as GNOME's portal leaves
/// it out, and so is a key whose type no toolkit reads from the portal.
pub fn defaults() -> Namespaces {
    let files: Vec<gvdb::read::File<'static>> = directories()
        .into_iter()
        .filter_map(|dir| gvdb::read::File::from_file(&dir.join("gschemas.compiled")).ok())
        .collect();
    let tables: Vec<_> = files
        .iter()
        .filter_map(|file| file.hash_table().ok())
        .collect();
    let mut namespaces = Namespaces::new();
    for schema in SCHEMAS {
        let Some(table) = tables
            .iter()
            .find_map(|table| table.get_hash_table(schema).ok())
        else {
            continue;
        };
        let keys = table
            .keys()
            .filter_map(Result::ok)
            // `.path` and the like are the schema's own, and a name that
            // ends in `/` is a child schema's.
            .filter(|key| !key.is_empty() && !key.starts_with('.') && !key.ends_with('/'));
        let settings = keys
            .filter_map(|key| {
                let value = table.get_value(&key).ok()?;
                Some((key, default_of(&value)?))
            })
            .collect();
        namespaces.insert((*schema).to_owned(), settings);
    }
    namespaces
}

/// Where `GSettings` looks for the system's schemas, first first: each of
/// `XDG_DATA_DIRS`', where GNOME's are installed.
fn directories() -> Vec<PathBuf> {
    let data_dirs = std::env::var("XDG_DATA_DIRS")
        .ok()
        .filter(|dirs| !dirs.is_empty())
        .unwrap_or_else(|| "/usr/local/share:/usr/share".to_owned());
    data_dirs
        .split(':')
        .filter(|dir| !dir.is_empty())
        .map(|dir| PathBuf::from(dir).join("glib-2.0/schemas"))
        .collect()
}

/// A key's default, the first of what its schema compiles it to: `(value,
/// …)`, with its range or its enum's values after it.
fn default_of(key: &zvariant::Value<'_>) -> Option<OwnedVariant> {
    let zvariant::Value::Structure(fields) = key else {
        return None;
    };
    variant_of(fields.fields().first()?)
}

/// `value` in zbus's own type: a basic type, or an array of strings, the
/// types GNOME's desktop schemas give what GTK and libadwaita read.
fn variant_of(value: &zvariant::Value<'_>) -> Option<OwnedVariant> {
    use zvariant::Value;
    Some(match value {
        Value::Bool(value) => (*value).into(),
        Value::U8(value) => (*value).into(),
        Value::I16(value) => (*value).into(),
        Value::U16(value) => (*value).into(),
        Value::I32(value) => (*value).into(),
        Value::U32(value) => (*value).into(),
        Value::I64(value) => (*value).into(),
        Value::U64(value) => (*value).into(),
        Value::F64(value) => (*value).into(),
        Value::Str(value) => Str::from(value.as_str().to_owned()).into(),
        Value::Array(array) => {
            let strings = array
                .iter()
                .map(|each| match each {
                    Value::Str(each) => Some(each.as_str().to_owned()),
                    _ => None,
                })
                .collect::<Option<Vec<String>>>()?;
            OwnedVariant::try_from(zbus::wire::Variant::from(strings)).ok()?
        }
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gnome_s_defaults_come_from_its_schemas() {
        let defaults = defaults();
        let interface = &defaults["org.gnome.desktop.interface"];
        let font = String::try_from(interface["font-name"].clone()).unwrap();
        assert!(font.starts_with("Adwaita Sans "), "{font}");
        // An enum's default is its value's name, as GSettings gives it.
        assert_eq!(
            String::try_from(interface["color-scheme"].clone()).unwrap(),
            "default"
        );
        assert_eq!(
            f64::try_from(interface["text-scaling-factor"].clone()).unwrap(),
            1.0
        );
        assert!(!interface.contains_key(".path"));
        let mouse = &defaults["org.gnome.desktop.peripherals.mouse"];
        assert!(i32::try_from(mouse["double-click"].clone()).unwrap() > 0);
    }
}
