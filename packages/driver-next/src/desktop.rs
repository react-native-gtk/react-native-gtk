//! The desktop the driver's apps run on, so that what an app shows depends
//! on neither the machine's desktop nor its GPU: a directory of its own, the
//! apps' `XDG_RUNTIME_DIR`, where each launch's compositor listens; GNOME's
//! two fonts alone; GTK's Vulkan renderer on Mesa's software driver;
//! settings from GTK's settings file alone, with no portal, `GSettings` or
//! accessibility bus, but a launch's own; and a home for each launch. It
//! goes when the driver does.

use std::ffi::OsString;
use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};

use crate::protocol::{ColorScheme, Settings};

/// GNOME's interface and monospace fonts, which are the only fonts the apps
/// see: where Fedora's packages put them, or where GNOME's Flatpak runtime
/// has them.
const FONT_DIR_CHOICES: [&[&str]; 2] = [
    &[
        "/usr/share/fonts/adwaita-sans-fonts",
        "/usr/share/fonts/adwaita-mono-fonts",
    ],
    &["/usr/share/fonts/Adwaita"],
];
/// What to install when the desktop lacks what it needs, on Fedora.
const INSTALL_HINT: &str = "dnf install adwaita-sans-fonts adwaita-mono-fonts mesa-vulkan-drivers";

pub struct Desktop {
    runtime_dir: PathBuf,
    /// What the apps run with whatever their launch: the fonts' configuration
    /// and the Vulkan driver, once found.
    found: Option<Found>,
}

struct Found {
    fonts_config: PathBuf,
    lavapipe: PathBuf,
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
        Ok(Self {
            runtime_dir,
            found: None,
        })
    }

    /// The apps' `XDG_RUNTIME_DIR`.
    pub fn runtime_dir(&self) -> &Path {
        &self.runtime_dir
    }

    /// The environment launch `number` runs its app with, with `settings`:
    /// a home and a configuration of its own, made now, in `dir`.
    ///
    /// # Errors
    ///
    /// What the desktop lacks, and how to install it, or why a file couldn't
    /// be written.
    pub fn environment(
        &mut self,
        dir: &Path,
        settings: &Settings,
    ) -> Result<Vec<(&'static str, OsString)>, String> {
        let found = self.find()?;
        let (fonts_config, lavapipe) = (found.fonts_config.clone(), found.lavapipe.clone());
        let home = dir.join("home");
        let config = dir.join("config");
        let written = fs::create_dir_all(&home)
            .and_then(|()| fs::create_dir_all(config.join("gtk-4.0")))
            .and_then(|()| fs::write(config.join("gtk-4.0/settings.ini"), settings_ini(settings)));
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
            ("VK_DRIVER_FILES", lavapipe.into()),
            ("GDK_DISABLE", "gl".into()),
            // Settings from settings.ini alone: no portal or GSettings, and
            // no accessibility bus, but for a launch with its own.
            ("GSETTINGS_BACKEND", "memory".into()),
            ("GDK_DEBUG", "no-portals".into()),
            ("GTK_A11Y", "none".into()),
            // libadwaita takes the color scheme from its portal or its
            // GSettings, not from GTK's settings, unless this says it.
            (
                "ADW_DEBUG_COLOR_SCHEME",
                if dark { "prefer-dark" } else { "default" }.into(),
            ),
            ("FONTCONFIG_FILE", fonts_config.into()),
        ];
        if let Some(languages) = &settings.languages {
            env.push(("LANGUAGE", languages.into()));
        }
        Ok(env)
    }

    /// The fonts and the Vulkan driver, found the first time they are needed.
    fn find(&mut self) -> Result<&Found, String> {
        if self.found.is_none() {
            let font_dirs = FONT_DIR_CHOICES
                .iter()
                .find(|dirs| dirs.iter().all(|dir| Path::new(dir).is_dir()));
            let lavapipe = find_lavapipe();
            let (Some(font_dirs), Some(lavapipe)) = (font_dirs, lavapipe.clone()) else {
                let mut missing = Vec::new();
                if font_dirs.is_none() {
                    missing.push("the Adwaita Sans and Mono fonts");
                }
                if lavapipe.is_none() {
                    missing.push("Mesa's software Vulkan driver");
                }
                return Err(format!(
                    "the desktop needs {}: {INSTALL_HINT}",
                    missing.join(" and ")
                ));
            };
            let fonts_config = self.runtime_dir.join("fonts.conf");
            let dirs: String = font_dirs
                .iter()
                .map(|dir| ["  <dir>", dir, "</dir>\n"].concat())
                .collect();
            fs::write(
                &fonts_config,
                format!(
                    "<?xml version=\"1.0\"?>\n\
                     <!DOCTYPE fontconfig SYSTEM \"urn:fontconfig:fonts.dtd\">\n\
                     <fontconfig>\n{dirs}  <cachedir>{}</cachedir>\n</fontconfig>\n",
                    self.runtime_dir.join("fontconfig").display()
                ),
            )
            .map_err(|error| format!("the fonts' configuration could not be written: {error}"))?;
            self.found = Some(Found {
                fonts_config,
                lavapipe,
            });
        }
        Ok(self.found.as_ref().expect("found above"))
    }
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
    // GTK scales text through the font's resolution: 96 dots per inch, in
    // 1024ths, is no scaling. The caret doesn't blink, so it always shows.
    #[allow(clippy::cast_possible_truncation)]
    let dpi = (96.0 * 1024.0 * text_scale).round() as i64;
    format!(
        "[Settings]\n\
         gtk-font-name=Adwaita Sans 11\n\
         gtk-xft-dpi={dpi}\n\
         gtk-interface-color-scheme={color_scheme}\n\
         gtk-cursor-blink=false\n\
         gtk-enable-animations={animations}\n\
         gtk-interface-reduced-motion={reduced_motion}\n"
    )
}

/// Where Mesa's software Vulkan driver, lavapipe, registers itself: the
/// system's driver, or that of the Flatpak runtime's graphics extension,
/// under its architecture's directory.
fn find_lavapipe() -> Option<PathBuf> {
    let mut dirs = vec![PathBuf::from("/usr/share/vulkan/icd.d")];
    if let Ok(architectures) = fs::read_dir("/usr/lib") {
        dirs.extend(
            architectures
                .flatten()
                .map(|entry| entry.path().join("GL/default/vulkan/icd.d")),
        );
    }
    dirs.into_iter().find_map(|dir| {
        fs::read_dir(&dir).ok()?.flatten().find_map(|entry| {
            let name = entry.file_name();
            let name = name.to_str()?;
            let json = Path::new(name)
                .extension()
                .is_some_and(|extension| extension.eq_ignore_ascii_case("json"));
            (name.starts_with("lvp_icd.") && json).then(|| entry.path())
        })
    })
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
            languages: None,
        };
        assert_eq!(
            settings_ini(&settings),
            "[Settings]\ngtk-font-name=Adwaita Sans 11\ngtk-xft-dpi=122880\n\
             gtk-interface-color-scheme=dark\ngtk-cursor-blink=false\n\
             gtk-enable-animations=true\ngtk-interface-reduced-motion=reduce\n"
        );
        assert!(settings_ini(&Settings::default()).contains("gtk-xft-dpi=98304\n"));
    }
}
