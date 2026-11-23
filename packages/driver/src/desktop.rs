//! The desktop the driver's apps run on, so that what an app shows depends
//! on neither the machine's desktop nor its GPU: a directory of its own, the
//! apps' `XDG_RUNTIME_DIR`, where each launch's compositor listens; GNOME's
//! two fonts and its emoji alone, of the system's (fonts.conf); GTK's
//! Vulkan renderer on Mesa's software driver; the desktop's settings from a
//! launch's own portal (portal/settings.rs), `GSettings`' defaults, and no
//! accessibility bus but a launch's own; and a home for each launch. It goes
//! when the driver does.

use std::ffi::OsString;
use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};

/// Which of the system's fonts the apps see, in fontconfig's user
/// configuration.
const FONTS_CONF: &str = include_str!("fonts.conf");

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

/// The environment a launch runs its app with: a home and a configuration
/// of its own, made now, in `dir`, GTK's portals with `portal`, the
/// driver's, and the person's `languages`.
///
/// # Errors
///
/// Why a file couldn't be written.
pub fn environment(
    dir: &Path,
    portal: bool,
    languages: Option<&str>,
) -> Result<Vec<(&'static str, OsString)>, String> {
    let home = dir.join("home");
    let config = dir.join("config");
    let written = fs::create_dir_all(&home)
        .and_then(|()| fs::create_dir_all(config.join("fontconfig")))
        .and_then(|()| fs::write(config.join("fontconfig/fonts.conf"), FONTS_CONF));
    written.map_err(|error| format!("the app's home could not be made: {error}"))?;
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
        // The desktop's settings from its portal, and what GSettings reads
        // the schemas' defaults, never the machine's dconf; no accessibility
        // bus, but for a launch with its own.
        ("GSETTINGS_BACKEND", "memory".into()),
        ("GTK_A11Y", "none".into()),
    ];
    // A desktop without a portal: GTK in a sandbox would ask for one anyway.
    if !portal {
        env.push(("GDK_DEBUG", "no-portals".into()));
    }
    if let Some(languages) = languages {
        env.push(("LANGUAGE", languages.into()));
    }
    Ok(env)
}

impl Drop for Desktop {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.runtime_dir);
    }
}
