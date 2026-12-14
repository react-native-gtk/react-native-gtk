//! The desktop the automation tool's apps run on, so that what an app shows depends
//! on neither the machine's desktop nor its GPU: a directory of its own, the
//! apps' `XDG_RUNTIME_DIR`, where each launch's compositor listens; GNOME's
//! two fonts and its emoji alone, of the system's (fonts.conf); GTK's
//! Vulkan renderer on Mesa's software driver; the desktop's settings from a
//! launch's own portal (portal/settings.rs), `GSettings`' defaults, and no
//! accessibility bus but a launch's own; and a home for each launch. It goes
//! when the automation tool does.
//!
//! Each desktop's directory is in `rngtk-automation/desktops/`, in the user's
//! runtime directory, and its automation tool holds a lock on it while it runs, which
//! the kernel lets go of however the automation tool ends. An automation tool that is killed
//! can't remove its directory, so each new automation tool removes those nobody
//! holds, under the lock of `desktops/` itself, which makes and removes
//! them one automation tool at a time.

use std::ffi::OsString;
use std::fs::{self, DirBuilder, File};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};

/// Which of the system's fonts the apps see, in fontconfig's user
/// configuration.
const FONTS_CONF: &str = include_str!("fonts.conf");
/// A user stylesheet for GTK that leaves out windows' shadows, which
/// libadwaita draws apart from their edge, an outline.
const NO_WINDOW_SHADOWS: &str = "window.csd { box-shadow: none; }\n";
/// What the automation tools' desktops are made and removed under.
const DESKTOPS_LOCK: &str = ".lock";

pub struct Desktop {
    runtime_dir: PathBuf,
    /// The directory, opened, whose lock says the desktop is in use.
    _lock: File,
}

impl Desktop {
    /// A desktop in the user's runtime directory, or the temporary one, named
    /// after the automation tool's process, once the desktops of automation tools that have
    /// gone are removed.
    ///
    /// # Errors
    ///
    /// If its directory can't be made or locked.
    pub fn new() -> io::Result<Self> {
        let base =
            std::env::var_os("XDG_RUNTIME_DIR").map_or_else(std::env::temp_dir, PathBuf::from);
        let desktops = base.join("rngtk-automation/desktops");
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&desktops)?;
        let _all = lock_desktops(&desktops)?;
        for entry in fs::read_dir(&desktops)? {
            let path = entry?.path();
            // A directory nobody holds is an automation tool's that has gone.
            if path.is_dir() && File::open(&path)?.try_lock().is_ok() {
                fs::remove_dir_all(&path)?;
            }
        }
        let runtime_dir = desktops.join(std::process::id().to_string());
        DirBuilder::new().mode(0o700).create(&runtime_dir)?;
        let lock = File::open(&runtime_dir)?;
        lock.try_lock().map_err(io::Error::from)?;
        Ok(Self {
            runtime_dir,
            _lock: lock,
        })
    }

    /// The apps' `XDG_RUNTIME_DIR`.
    pub fn runtime_dir(&self) -> &Path {
        &self.runtime_dir
    }
}

/// The environment a launch runs its app with: a home and a configuration
/// of its own, made now, in `dir`, GTK's portals with `portal`, the
/// automation tool's, the person's `languages`, without `window_shadows`, a
/// stylesheet that leaves them out, and, unless `gpu`, the software
/// renderer.
///
/// # Errors
///
/// Why a file couldn't be written.
pub fn environment(
    dir: &Path,
    portal: bool,
    languages: Option<&str>,
    window_shadows: bool,
    gpu: bool,
) -> Result<Vec<(&'static str, OsString)>, String> {
    let home = dir.join("home");
    let config = dir.join("config");
    let written = fs::create_dir_all(&home)
        .and_then(|()| fs::create_dir_all(config.join("fontconfig")))
        .and_then(|()| fs::write(config.join("fontconfig/fonts.conf"), FONTS_CONF));
    written
        .and_then(|()| {
            if window_shadows {
                return Ok(());
            }
            fs::create_dir_all(config.join("gtk-4.0"))?;
            fs::write(config.join("gtk-4.0/gtk.css"), NO_WINDOW_SHADOWS)
        })
        .map_err(|error| format!("the app's home could not be made: {error}"))?;
    let mut env: Vec<(&'static str, OsString)> = vec![
        ("HOME", home.into()),
        ("XDG_CONFIG_HOME", config.into()),
        ("LANG", "C.UTF-8".into()),
        ("GDK_BACKEND", "wayland".into()),
        // The desktop's settings from its portal, and what GSettings reads
        // the schemas' defaults, never the machine's dconf; no accessibility
        // bus, but for a launch with its own.
        ("GSETTINGS_BACKEND", "memory".into()),
        ("GTK_A11Y", "none".into()),
    ];
    if !gpu {
        // GTK's default renderer, on the software Vulkan driver, which
        // draws the same pixels on every machine, with a GPU or without,
        // and without OpenGL, which there is no device for.
        env.extend([
            ("GSK_RENDERER", "vulkan".into()),
            ("VK_LOADER_DRIVERS_SELECT", "lvp_icd.*".into()),
            ("GDK_DISABLE", "gl".into()),
        ]);
    }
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
        // Without the lock, the directory is left for the next automation
        // tool to remove.
        if let Some(Ok(_all)) = self.runtime_dir.parent().map(lock_desktops) {
            let _ = fs::remove_dir_all(&self.runtime_dir);
        }
    }
}

/// Locks `desktops`, until the file it returns is closed.
fn lock_desktops(desktops: &Path) -> io::Result<File> {
    let lock = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(desktops.join(DESKTOPS_LOCK))?;
    lock.lock()?;
    Ok(lock)
}
