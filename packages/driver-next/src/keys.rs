//! Which keys a person presses for a key's name or a character, on the
//! seat's keyboard layout: the key, and the modifiers held with it, as Shift
//! for a capital. It reads the layout itself, with xkbcommon, so typing works
//! on any layout the seat has, not a table of US keys.

use std::collections::HashMap;

use smithay::input::keyboard::{Keycode, Keysym, xkb};

/// A key, and the modifier keys held while it is pressed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Stroke {
    pub key: Keycode,
    pub modifiers: Vec<Keycode>,
}

/// The modifiers a key's name may start a combination with, by the name
/// people give them, and the key that holds each.
const MODIFIERS: [(&str, &str); 4] = [
    ("Control", "Control_L"),
    ("Shift", "Shift_L"),
    ("Alt", "Alt_L"),
    ("Super", "Super_L"),
];

/// The keys of a keyboard layout.
pub struct Keys {
    keymap: xkb::Keymap,
    /// The modifier keys that reach a key's other levels, Shift and the
    /// third level's key, in the order tried.
    level_combinations: Vec<Vec<Keycode>>,
    strokes: HashMap<u32, Option<Stroke>>,
}

impl Keys {
    /// The keys of the keymap `keymap`, as the seat sends it to clients.
    ///
    /// # Errors
    ///
    /// If the keymap can't be compiled.
    pub fn new(keymap: &str) -> Result<Self, String> {
        let context = xkb::Context::new(xkb::CONTEXT_NO_ENVIRONMENT_NAMES);
        let keymap = xkb::Keymap::new_from_string(
            &context,
            keymap.to_owned(),
            xkb::KEYMAP_FORMAT_TEXT_V1,
            xkb::COMPILE_NO_FLAGS,
        )
        .ok_or("the seat's keymap could not be compiled")?;
        let mut keys = Self {
            keymap,
            level_combinations: Vec::new(),
            strokes: HashMap::new(),
        };
        let shift = keys.unmodified_key(Keysym::Shift_L);
        let level3 = keys.unmodified_key(Keysym::ISO_Level3_Shift);
        keys.level_combinations = [
            Some(vec![]),
            shift.map(|s| vec![s]),
            level3.map(|l| vec![l]),
        ]
        .into_iter()
        .chain([shift.zip(level3).map(|(s, l)| vec![s, l])])
        .flatten()
        .collect();
        Ok(keys)
    }

    /// The keys that type `keysym`: the first key that gives it, with the
    /// fewest modifiers.
    pub fn stroke(&mut self, keysym: Keysym) -> Option<Stroke> {
        if let Some(stroke) = self.strokes.get(&keysym.raw()) {
            return stroke.clone();
        }
        let stroke = self.level_combinations.iter().find_map(|modifiers| {
            self.keycodes().find_map(|key| {
                let mut state = xkb::State::new(&self.keymap);
                for &modifier in modifiers {
                    state.update_key(modifier, xkb::KeyDirection::Down);
                }
                (state.key_get_one_sym(key) == keysym).then(|| Stroke {
                    key,
                    modifiers: modifiers.clone(),
                })
            })
        });
        self.strokes.insert(keysym.raw(), stroke.clone());
        stroke
    }

    /// The key that gives `keysym` with no modifier held.
    fn unmodified_key(&self, keysym: Keysym) -> Option<Keycode> {
        self.keycodes()
            .find(|&key| xkb::State::new(&self.keymap).key_get_one_sym(key) == keysym)
    }

    fn keycodes(&self) -> impl Iterator<Item = Keycode> + '_ {
        (self.keymap.min_keycode().raw()..=self.keymap.max_keycode().raw()).map(Keycode::new)
    }

    /// The keys a combination of names presses, as `Control+Shift+Tab`: its
    /// modifiers, held from the first, then its key, by its keysym's name,
    /// with what its level needs held.
    ///
    /// # Errors
    ///
    /// If a name is no key's, or no key on the layout gives it.
    pub fn combination(&mut self, combination: &str) -> Result<Stroke, String> {
        let mut names: Vec<&str> = combination.split('+').collect();
        let key_name = names.pop().unwrap_or_default();
        let mut modifiers = Vec::new();
        for name in names {
            let keysym_name = MODIFIERS
                .iter()
                .find(|(modifier, _)| modifier.eq_ignore_ascii_case(name))
                .map(|(_, keysym)| *keysym)
                .ok_or_else(|| {
                    format!("{name} in \"{combination}\" is no modifier: they are Control, Shift, Alt and Super")
                })?;
            let stroke = self.stroke(keysym(keysym_name).expect("modifiers have keysyms"));
            modifiers.push(
                stroke
                    .ok_or_else(|| format!("the keyboard layout has no {name} key"))?
                    .key,
            );
        }
        let key = keysym(key_name).ok_or_else(|| format!("there is no key \"{key_name}\""))?;
        let mut stroke = self
            .stroke(key)
            .ok_or_else(|| format!("the keyboard layout has no key for \"{key_name}\""))?;
        for modifier in stroke.modifiers.drain(..) {
            if !modifiers.contains(&modifier) {
                modifiers.push(modifier);
            }
        }
        stroke.modifiers = modifiers;
        Ok(stroke)
    }

    /// The keys that type `character`: Return for a newline, Tab for a tab.
    ///
    /// # Errors
    ///
    /// If no key on the layout types it.
    pub fn character(&mut self, character: char) -> Result<Stroke, String> {
        let keysym = match character {
            '\n' => Keysym::Return,
            '\t' => Keysym::Tab,
            _ => xkb::utf32_to_keysym(u32::from(character)),
        };
        self.stroke(keysym)
            .ok_or_else(|| format!("the keyboard layout has no key that types {character:?}"))
    }
}

/// A keysym by its name, as `Return`, `a`, `Page_Up` or `ccedilla`, in any
/// case where the exact case names none.
fn keysym(name: &str) -> Option<Keysym> {
    [xkb::KEYSYM_NO_FLAGS, xkb::KEYSYM_CASE_INSENSITIVE]
        .into_iter()
        .map(|flags| xkb::keysym_from_name(name, flags))
        .find(|keysym| *keysym != Keysym::NoSymbol)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The keys of a US layout, as the seat has it.
    fn us() -> Keys {
        let context = xkb::Context::new(xkb::CONTEXT_NO_ENVIRONMENT_NAMES);
        let keymap = xkb::Keymap::new_from_names(
            &context,
            "evdev",
            "pc105",
            "us",
            "",
            None,
            xkb::COMPILE_NO_FLAGS,
        )
        .unwrap();
        Keys::new(&keymap.get_as_string(xkb::KEYMAP_FORMAT_TEXT_V1)).unwrap()
    }

    // Linux's key codes, plus 8, as xkb counts them.
    const KEY_A: u32 = 30 + 8;
    const KEY_1: u32 = 2 + 8;
    const KEY_ENTER: u32 = 28 + 8;
    const KEY_TAB: u32 = 15 + 8;
    const KEY_LEFTSHIFT: u32 = 42 + 8;
    const KEY_LEFTCTRL: u32 = 29 + 8;

    fn stroke(key: u32, modifiers: &[u32]) -> Stroke {
        Stroke {
            key: Keycode::new(key),
            modifiers: modifiers.iter().copied().map(Keycode::new).collect(),
        }
    }

    #[test]
    fn types_lowercase_capitals_and_symbols() {
        let mut keys = us();
        assert_eq!(keys.character('a'), Ok(stroke(KEY_A, &[])));
        assert_eq!(keys.character('A'), Ok(stroke(KEY_A, &[KEY_LEFTSHIFT])));
        assert_eq!(keys.character('!'), Ok(stroke(KEY_1, &[KEY_LEFTSHIFT])));
        assert_eq!(keys.character('\n'), Ok(stroke(KEY_ENTER, &[])));
    }

    #[test]
    fn a_character_the_layout_lacks_is_an_error() {
        assert!(us().character('é').is_err());
    }

    #[test]
    fn combinations_hold_their_modifiers_then_press_their_key() {
        let mut keys = us();
        assert_eq!(
            keys.combination("Control+Shift+Tab"),
            Ok(stroke(KEY_TAB, &[KEY_LEFTCTRL, KEY_LEFTSHIFT]))
        );
        assert_eq!(keys.combination("Return"), Ok(stroke(KEY_ENTER, &[])));
        // Names in any case, as v1's `Space` and `Backspace`.
        assert_eq!(
            keys.combination("control+a"),
            Ok(stroke(KEY_A, &[KEY_LEFTCTRL]))
        );
        assert!(keys.combination("Space").is_ok());
        assert!(keys.combination("Backspace").is_ok());
    }

    #[test]
    fn unknown_names_are_errors() {
        let mut keys = us();
        assert!(keys.combination("Hyper+a").is_err());
        assert!(keys.combination("NotAKey").is_err());
    }
}
