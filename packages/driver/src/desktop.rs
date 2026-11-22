//! The desktop the driver's apps run on, so that what an app shows depends
//! on neither the machine's desktop nor its GPU: a directory of its own, the
//! apps' `XDG_RUNTIME_DIR`, where each launch's compositor listens; GNOME's
//! two fonts and its emoji alone, of the system's (fonts.conf); GTK's
//! Vulkan renderer on Mesa's software driver;
//! settings from GTK's settings file alone, with no `GSettings`, and no
//! portal or accessibility bus but a launch's own; and a home for each
//! launch. It
//! goes when the driver does.

use std::ffi::OsString;
use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};

use crate::protocol::{ColorScheme, Settings};

/// Which of the system's fonts the apps see, in fontconfig's user
/// configuration.
const FONTS_CONF: &str = include_str!("fonts.conf");

/// GNOME's interface font, as `org.gnome.desktop.interface`'s `font-name`
/// has it by default.
const INTERFACE_FONT: &str = "Adwaita Sans 11";

pub struct Desktop {
    runtime_dir: PathBuf,
}

impl Desktop {
    /// A desktop in the user's runtime directory, or the temporary one, named
    /// after the driver's process.
    ///
    /// # Errors
    ///
    /// If its directory can't be made.
    pub fn new() -> io::Result<Self> {
        let base =
            std::env::var_os("XDG_RUNTIME_DIR").map_or_else(std::env::temp_dir, PathBuf::from);
        let runtime_dir = base.join(format!("rngtk-driver-{}", std::process::id()));
        if runtime_dir.exists() {
            fs::remove_dir_all(&runtime_dir)?;
        }
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&runtime_dir)?;
        Ok(Self { runtime_dir })
    }

    /// The apps' `XDG_RUNTIME_DIR`.
    pub fn runtime_dir(&self) -> &Path {
        &self.runtime_dir
    }
}

/// The environment a launch runs its app with, with `settings`: a home and
/// a configuration of its own, made now, in `dir`, and GTK's portals with
/// `portal`, the driver's.
///
/// # Errors
///
/// Why a file couldn't be written.
pub fn environment(
    dir: &Path,
    settings: &Settings,
    portal: bool,
) -> Result<Vec<(&'static str, OsString)>, String> {
    let home = dir.join("home");
    let config = dir.join("config");
    let written = fs::create_dir_all(&home)
        .and_then(|()| fs::create_dir_all(config.join("gtk-4.0")))
        .and_then(|()| fs::write(config.join("gtk-4.0/settings.ini"), settings_ini(settings)))
        .and_then(|()| fs::create_dir_all(config.join("fontconfig")))
        .and_then(|()| fs::write(config.join("fontconfig/fonts.conf"), FONTS_CONF));
    written.map_err(|error| format!("the app's home could not be made: {error}"))?;
    let dark = settings.color_scheme == Some(ColorScheme::Dark);
    let mut env: Vec<(&'static str, OsString)> = vec![
        ("HOME", home.into()),
        ("XDG_CONFIG_HOME", config.into()),
        ("LANG", "C.UTF-8".into()),
        ("GDK_BACKEND", "wayland".into()),
        // GTK's default renderer, on the software Vulkan driver, which
        // draws the same pixels on every machine, with a GPU or without,
        // and without OpenGL, which there is no device for.
        ("GSK_RENDERER", "vulkan".into()),
        ("VK_LOADER_DRIVERS_SELECT", "lvp_icd.*".into()),
        ("GDK_DISABLE", "gl".into()),
        // Settings from settings.ini alone: no GSettings, and no portal or
        // accessibility bus, but for a launch with its own. GTK uses what
        // the driver's portal has, which has no settings.
        ("GSETTINGS_BACKEND", "memory".into()),
        ("GTK_A11Y", "none".into()),
        // libadwaita takes the color scheme from its portal or its
        // GSettings, not from GTK's settings, unless this says it.
        (
            "ADW_DEBUG_COLOR_SCHEME",
            if dark { "prefer-dark" } else { "default" }.into(),
        ),
    ];
    if !portal {
        env.push(("GDK_DEBUG", "no-portals".into()));
    }
    if let Some(languages) = &settings.languages {
        env.push(("LANGUAGE", languages.into()));
    }
    Ok(env)
}

impl Drop for Desktop {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.runtime_dir);
    }
}

/// GTK's settings for `settings`, in its settings file.
fn settings_ini(settings: &Settings) -> String {
    let text_scale = settings.text_scale.unwrap_or(1.0);
    let color_scheme = match settings.color_scheme {
        Some(ColorScheme::Dark) => "dark",
        Some(ColorScheme::Light) | None => "light",
    };
    let animations = settings.animations.unwrap_or(false);
    let reduced_motion = if settings.reduced_motion.unwrap_or(false) {
        "reduce"
    } else {
        "no-preference"
    };
    let overlay_scrolling = settings.overlay_scrolling.unwrap_or(true);
    // GTK scales text through the font's resolution: 96 dots per inch, in
    // 1024ths, is no scaling. The caret doesn't blink, so it always shows.
    #[allow(clippy::cast_possible_truncation)]
    let dpi = (96.0 * 1024.0 * text_scale).round() as i64;
    // GNOME's interface font, its schema's default, which GTK reads from
    // GNOME's settings only through the portal, which the apps have none of:
    // without it, GTK takes its own, Sans 10.
    format!(
        "[Settings]\n\
         gtk-font-name={INTERFACE_FONT}\n\
         gtk-xft-dpi={dpi}\n\
         gtk-interface-color-scheme={color_scheme}\n\
         gtk-cursor-blink=false\n\
         gtk-enable-animations={animations}\n\
         gtk-interface-reduced-motion={reduced_motion}\n\
         gtk-overlay-scrolling={overlay_scrolling}\n"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_become_gtks() {
        let settings = Settings {
            text_scale: Some(1.25),
            color_scheme: Some(ColorScheme::Dark),
            animations: Some(true),
            reduced_motion: Some(true),
            overlay_scrolling: Some(false),
            languages: None,
        };
        assert_eq!(
            settings_ini(&settings),
            "[Settings]\ngtk-font-name=Adwaita Sans 11\ngtk-xft-dpi=122880\n\
             gtk-interface-color-scheme=dark\ngtk-cursor-blink=false\n\
             gtk-enable-animations=true\ngtk-interface-reduced-motion=reduce\n\
             gtk-overlay-scrolling=false\n"
        );
        assert!(settings_ini(&Settings::default()).contains("gtk-xft-dpi=98304\n"));
    }
}
