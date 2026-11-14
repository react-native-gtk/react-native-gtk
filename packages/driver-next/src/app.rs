//! The app the driver runs: started in a process group of its own, so it and
//! what it starts go together, with its standard output and error on one
//! pipe, so its log keeps their order, read on a thread of its own. Its log
//! and its exit come to the event loop as events.

use std::collections::BTreeMap;
use std::fs::File;
use std::io::{self, Read};
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use calloop::channel::Sender;
use rustix::pipe::{PipeFlags, pipe_with};
use rustix::process::{Pid, Signal, kill_process_group};

/// How long the app's exit waits for the rest of its output, which a process
/// it started may hold open.
const LAST_OUTPUT_WAIT: Duration = Duration::from_millis(200);

/// What the app does, as the event loop hears of it.
pub enum AppEvent {
    /// It wrote this to its standard output or error.
    Output(Vec<u8>),
    /// It exited.
    Exited(ExitStatus),
}

/// How the app starts: its command, the environment it runs with, alone, and
/// where it runs.
pub struct AppCommand<'a> {
    pub argv: &'a [String],
    pub env: &'a BTreeMap<String, String>,
    pub cwd: Option<&'a Path>,
}

/// A running app.
pub struct App {
    pid: u32,
}

impl App {
    /// Starts the app, with `extra_env` added to its environment, and sends
    /// what it does to `events`.
    ///
    /// # Errors
    ///
    /// If it couldn't start.
    pub fn spawn(
        command: &AppCommand<'_>,
        extra_env: &[(&str, &std::ffi::OsStr)],
        events: Sender<AppEvent>,
    ) -> io::Result<Self> {
        let [program, args @ ..] = command.argv else {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "the app's command is empty",
            ));
        };
        let (reader, writer) = pipe_with(PipeFlags::CLOEXEC)?;
        let mut process = Command::new(program);
        process
            .args(args)
            .env_clear()
            .envs(command.env)
            .stdin(Stdio::null())
            .stdout(Stdio::from(writer.try_clone()?))
            .stderr(Stdio::from(writer))
            .process_group(0);
        for (name, value) in extra_env {
            process.env(name, value);
        }
        if let Some(cwd) = command.cwd {
            process.current_dir(cwd);
        }
        let mut child = process.spawn()?;
        // The pipe's writing ends are the app's alone now.
        drop(process);
        let pid = child.id();

        let output = events.clone();
        let (read_all, all_read) = mpsc::channel::<()>();
        thread::spawn(move || {
            let mut reader = File::from(reader);
            let mut buffer = [0_u8; 8192];
            loop {
                match reader.read(&mut buffer) {
                    Ok(0) | Err(_) => break,
                    Ok(count) => {
                        if output
                            .send(AppEvent::Output(buffer[..count].to_vec()))
                            .is_err()
                        {
                            break;
                        }
                    }
                }
            }
            let _ = read_all.send(());
        });
        thread::spawn(move || {
            if let Ok(status) = child.wait() {
                // What it wrote comes first, unless what it started keeps the
                // pipe open.
                let _ = all_read.recv_timeout(LAST_OUTPUT_WAIT);
                let _ = events.send(AppEvent::Exited(status));
            }
        });
        Ok(Self { pid })
    }

    pub fn pid(&self) -> u32 {
        self.pid
    }

    /// Kills the app and every process in its group, which may have gone.
    pub fn kill(&self) {
        if let Some(pid) = i32::try_from(self.pid).ok().and_then(Pid::from_raw) {
            let _ = kill_process_group(pid, Signal::KILL);
        }
    }
}
