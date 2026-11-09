//! The desktop the driver's apps run on: a directory of its own, their
//! `XDG_RUNTIME_DIR`, where each launch's compositor listens. It goes when
//! the driver does.

use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};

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

impl Drop for Desktop {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.runtime_dir);
    }
}
