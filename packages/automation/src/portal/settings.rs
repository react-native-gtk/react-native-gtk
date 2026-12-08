//! The Settings portal: GNOME's settings as a new session has them
//! (schemas.rs), with the automation tool's desktop's over them and the launch's over
//! those, which a `changeSettings` action changes while the app runs, as a
//! person does in GNOME's Settings, with `SettingChanged`. Its
//! `org.freedesktop.appearance` follows GNOME's settings, as GNOME's portal
//! makes it.

// zbus's interfaces read the arguments the methods don't use.
#![allow(clippy::used_underscore_binding)]

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};

use zbus::wire::{Str, Variant};
use zbus::{Connection, OwnedVariant, interface};

use super::schemas::{self, Namespaces};
use super::{PATH, PortalError};
use crate::protocol::{self, AccentColor, ColorScheme};

const INTERFACE: &str = "org.gnome.desktop.interface";
const A11Y_INTERFACE: &str = "org.gnome.desktop.a11y.interface";
const APPEARANCE: &str = "org.freedesktop.appearance";

/// What the portal answers: GNOME's settings with the launch's over them,
/// and the appearance they make. Shared by the interface and what changes
/// them.
#[derive(Clone)]
pub struct Values(Arc<Mutex<Namespaces>>);

impl Values {
    /// GNOME's settings, read now, with `settings` over them. The caret
    /// doesn't blink, so it shows in every screenshot, and nothing animates
    /// unless asked, as animations draw differently each run.
    pub fn new(settings: &protocol::Settings) -> Self {
        let mut namespaces = schemas::defaults();
        set(&mut namespaces, INTERFACE, "cursor-blink", false.into());
        set(
            &mut namespaces,
            INTERFACE,
            "enable-animations",
            false.into(),
        );
        apply(&mut namespaces, settings);
        Self(Arc::new(Mutex::new(namespaces)))
    }

    fn lock(&self) -> MutexGuard<'_, Namespaces> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// Changes the settings `change` gives, and returns each setting that
    /// changed, with its value.
    fn change(&self, change: &protocol::Settings) -> Vec<(String, String, OwnedVariant)> {
        let mut namespaces = self.lock();
        let before = namespaces.clone();
        apply(&mut namespaces, change);
        namespaces
            .iter()
            .flat_map(|(namespace, keys)| {
                let before = before.get(namespace);
                keys.iter()
                    .filter(move |(key, value)| {
                        before.and_then(|keys| keys.get(*key)) != Some(value)
                    })
                    .map(move |(key, value)| (namespace.clone(), key.clone(), value.clone()))
            })
            .collect()
    }
}

/// Changes the settings `change` gives, and says so on the bus, as
/// GNOME's portal does when a person changes them.
pub async fn change(
    connection: &Connection,
    values: &Values,
    change: &protocol::Settings,
) -> zbus::Result<()> {
    for (namespace, key, value) in values.change(change) {
        connection
            .emit_signal(
                None::<&str>,
                PATH,
                "org.freedesktop.portal.Settings",
                "SettingChanged",
                &(namespace.as_str(), key.as_str(), Variant::from(value)),
            )
            .await?;
    }
    Ok(())
}

fn set(namespaces: &mut Namespaces, namespace: &str, key: &str, value: OwnedVariant) {
    namespaces
        .entry(namespace.to_owned())
        .or_default()
        .insert(key.to_owned(), value);
}

/// Sets in GNOME's settings what `settings` gives, and the appearance they
/// then make.
fn apply(namespaces: &mut Namespaces, settings: &protocol::Settings) {
    if let Some(scale) = settings.text_scale {
        set(namespaces, INTERFACE, "text-scaling-factor", scale.into());
    }
    if let Some(font) = &settings.font_name {
        set(namespaces, INTERFACE, "font-name", string(font));
    }
    if let Some(scheme) = settings.color_scheme {
        let scheme = match scheme {
            ColorScheme::Light => "default",
            ColorScheme::Dark => "prefer-dark",
        };
        set(namespaces, INTERFACE, "color-scheme", string(scheme));
    }
    if let Some(accent) = settings.accent_color {
        set(
            namespaces,
            INTERFACE,
            "accent-color",
            string(accent_name(accent)),
        );
    }
    if let Some(high_contrast) = settings.high_contrast {
        set(
            namespaces,
            A11Y_INTERFACE,
            "high-contrast",
            high_contrast.into(),
        );
    }
    if let Some(animations) = settings.animations {
        set(
            namespaces,
            INTERFACE,
            "enable-animations",
            animations.into(),
        );
    }
    if let Some(reduced) = settings.reduced_motion {
        let motion = if reduced { "reduce" } else { "no-preference" };
        set(namespaces, A11Y_INTERFACE, "reduced-motion", string(motion));
    }
    if let Some(overlay) = settings.overlay_scrolling {
        set(namespaces, INTERFACE, "overlay-scrolling", overlay.into());
    }
    let appearance = appearance(namespaces);
    namespaces.insert(APPEARANCE.to_owned(), appearance);
}

/// GNOME's name of an accent color, as `org.gnome.desktop.interface` has it.
fn accent_name(accent: AccentColor) -> &'static str {
    match accent {
        AccentColor::Blue => "blue",
        AccentColor::Teal => "teal",
        AccentColor::Green => "green",
        AccentColor::Yellow => "yellow",
        AccentColor::Orange => "orange",
        AccentColor::Red => "red",
        AccentColor::Pink => "pink",
        AccentColor::Purple => "purple",
        AccentColor::Slate => "slate",
    }
}

/// The color GNOME's portal gives for an accent color's name, as red, green
/// and blue from 0 to 1: libadwaita's own accent colors.
fn accent_rgb(name: &str) -> Option<(f64, f64, f64)> {
    let hex: u32 = match name {
        "blue" => 0x35_84_e4,
        "teal" => 0x21_90_a4,
        "green" => 0x3a_94_4a,
        "yellow" => 0xc8_88_00,
        "orange" => 0xed_5b_00,
        "red" => 0xe6_2d_42,
        "pink" => 0xd5_61_99,
        "purple" => 0x91_41_ac,
        "slate" => 0x6f_83_96,
        _ => return None,
    };
    let channel = |shift: u32| f64::from((hex >> shift) & 0xff) / 255.0;
    Some((channel(16), channel(8), channel(0)))
}

/// `org.freedesktop.appearance`, from GNOME's settings, as GNOME's portal
/// makes it: its color scheme, accent color, contrast and reduced motion.
fn appearance(namespaces: &Namespaces) -> std::collections::BTreeMap<String, OwnedVariant> {
    let get = |namespace: &str, key: &str| namespaces.get(namespace)?.get(key).cloned();
    let name =
        |namespace: &str, key: &str| get(namespace, key).and_then(|v| String::try_from(v).ok());
    let color_scheme: u32 = match name(INTERFACE, "color-scheme").as_deref() {
        Some("prefer-dark") => 1,
        Some("prefer-light") => 2,
        _ => 0,
    };
    let high_contrast = get(A11Y_INTERFACE, "high-contrast")
        .and_then(|v| bool::try_from(v).ok())
        .unwrap_or(false);
    let reduced_motion =
        u32::from(name(A11Y_INTERFACE, "reduced-motion").as_deref() == Some("reduce"));
    let accent = name(INTERFACE, "accent-color")
        .as_deref()
        .and_then(accent_rgb)
        .and_then(|rgb| OwnedVariant::try_from(Variant::from(rgb)).ok());
    [
        ("color-scheme", Some(color_scheme.into())),
        ("accent-color", accent),
        ("contrast", Some(u32::from(high_contrast).into())),
        ("reduced-motion", Some(reduced_motion.into())),
    ]
    .into_iter()
    .filter_map(|(key, value)| Some((key.to_owned(), value?)))
    .collect()
}

fn string(value: &str) -> OwnedVariant {
    Str::from(value.to_owned()).into()
}

pub struct Settings {
    pub values: Values,
}

// zbus calls the methods with what they take, by value and with `self`.
#[allow(clippy::unused_self, clippy::needless_pass_by_value)]
#[interface(name = "org.freedesktop.portal.Settings", spawn = false)]
impl Settings {
    /// Every setting in the namespaces `namespaces` matches: a namespace
    /// itself, those a name ending in `*` begins, or every one for an empty
    /// name or none at all.
    fn read_all(&self, namespaces: Vec<String>) -> HashMap<String, HashMap<String, OwnedVariant>> {
        let matches = |namespace: &str| {
            namespaces.is_empty()
                || namespaces
                    .iter()
                    .any(|pattern| match pattern.strip_suffix('*') {
                        _ if pattern.is_empty() => true,
                        Some(prefix) => namespace.starts_with(prefix),
                        None => namespace == pattern,
                    })
        };
        self.values
            .lock()
            .iter()
            .filter(|(namespace, _)| matches(namespace))
            .map(|(namespace, keys)| {
                let keys = keys.iter().map(|(key, value)| (key.clone(), value.clone()));
                (namespace.clone(), keys.collect())
            })
            .collect()
    }

    /// A setting, in a variant of its own, as the portal's deprecated
    /// `Read` has always answered.
    fn read(&self, namespace: &str, key: &str) -> Result<OwnedVariant, PortalError> {
        let value = self.read_one(namespace, key)?;
        OwnedVariant::try_from(Variant::Variant(Box::new(Variant::from(value))))
            .map_err(PortalError::ZBus)
    }

    fn read_one(&self, namespace: &str, key: &str) -> Result<OwnedVariant, PortalError> {
        self.values
            .lock()
            .get(namespace)
            .and_then(|keys| keys.get(key))
            .cloned()
            .ok_or_else(|| {
                PortalError::NotFound(format!(
                    "the automation tool's desktop has no setting {namespace} {key}"
                ))
            })
    }

    #[zbus(property, name = "version")]
    fn version(&self) -> u32 {
        2
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn value<T: TryFrom<OwnedVariant>>(namespaces: &Namespaces, namespace: &str, key: &str) -> T {
        T::try_from(namespaces[namespace][key].clone())
            .unwrap_or_else(|_| panic!("{namespace} {key} has another type"))
    }

    #[test]
    fn the_launch_s_settings_go_over_gnome_s_and_make_its_appearance() {
        let values = Values::new(&protocol::Settings {
            text_scale: Some(1.25),
            color_scheme: Some(ColorScheme::Dark),
            reduced_motion: Some(true),
            ..protocol::Settings::default()
        });
        let namespaces = &*values.lock();
        assert_eq!(
            value::<f64>(namespaces, INTERFACE, "text-scaling-factor"),
            1.25
        );
        assert!(!value::<bool>(namespaces, INTERFACE, "cursor-blink"));
        assert!(!value::<bool>(namespaces, INTERFACE, "enable-animations"));
        assert_eq!(value::<u32>(namespaces, APPEARANCE, "color-scheme"), 1);
        assert_eq!(value::<u32>(namespaces, APPEARANCE, "reduced-motion"), 1);
        assert_eq!(value::<u32>(namespaces, APPEARANCE, "contrast"), 0);
        // GNOME's own, which the launch doesn't change.
        assert!(value::<String>(namespaces, INTERFACE, "font-name").starts_with("Adwaita Sans "));
    }

    #[test]
    fn the_font_name_is_gnome_s_interface_font() {
        let values = Values::new(&protocol::Settings {
            font_name: Some("Noto Serif 12".to_owned()),
            ..protocol::Settings::default()
        });
        assert_eq!(
            value::<String>(&values.lock(), INTERFACE, "font-name"),
            "Noto Serif 12"
        );
    }

    #[test]
    fn high_contrast_makes_the_appearance_s_contrast() {
        let values = Values::new(&protocol::Settings {
            high_contrast: Some(true),
            ..protocol::Settings::default()
        });
        assert_eq!(value::<u32>(&values.lock(), APPEARANCE, "contrast"), 1);
    }

    #[test]
    fn the_accent_color_is_gnome_s_and_the_appearance_s() {
        let values = Values::new(&protocol::Settings {
            accent_color: Some(AccentColor::Purple),
            ..protocol::Settings::default()
        });
        let namespaces = &*values.lock();
        assert_eq!(
            value::<String>(namespaces, INTERFACE, "accent-color"),
            "purple"
        );
        let (red, green, blue) =
            <(f64, f64, f64)>::try_from(namespaces[APPEARANCE]["accent-color"].clone()).unwrap();
        assert_eq!(
            [red, green, blue].map(|channel| (channel * 255.0).round()),
            [145.0, 65.0, 172.0]
        );
    }

    #[test]
    fn a_change_says_what_it_changed() {
        let values = Values::new(&protocol::Settings::default());
        let changed = values.change(&protocol::Settings {
            color_scheme: Some(ColorScheme::Dark),
            ..protocol::Settings::default()
        });
        let keys: Vec<(&str, &str)> = changed
            .iter()
            .map(|(namespace, key, _)| (namespace.as_str(), key.as_str()))
            .collect();
        assert_eq!(
            keys,
            [(APPEARANCE, "color-scheme"), (INTERFACE, "color-scheme")]
        );
        // What it doesn't give stays as it was.
        assert_eq!(values.change(&protocol::Settings::default()), []);
        assert_eq!(
            value::<String>(&values.lock(), INTERFACE, "color-scheme"),
            "prefer-dark"
        );
    }
}
