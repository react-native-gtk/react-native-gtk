//! The app the automation tool runs: started in a process group of its own, so it and
//! what it starts go together, and killed if the automation tool dies (child.rs),
//! with its standard output and error on one pipe, so its log keeps their
//! order. The event loop polls the pipe and a pidfd, which is readable once
//! the app has exited, and reads the pipe first, so the exit comes after all
//! the app wrote.

use std::ffi::OsString;
use std::fs::File;
use std::io::{self, Read};
use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command, ExitStatus, Stdio};

use rustix::io::ioctl_fionbio;
use rustix::pipe::{PipeFlags, pipe_with};
use rustix::process::{Pid, PidfdFlags, Signal, kill_process_group, pidfd_open};

/// How the app starts: its command, the environment it runs with, alone, a
/// variable given twice taking its last value, and where it runs.
pub struct AppCommand<'a> {
    pub argv: &'a [String],
    pub env: &'a [(OsString, OsString)],
    pub cwd: Option<&'a Path>,
}

/// A running app. Dropped, it is killed, with what it started, and reaped.
pub struct App {
    child: Child,
    /// Readable once the app has exited.
    pidfd: OwnedFd,
    /// The pipe's reading end, which never blocks.
    output: File,
    /// Whether the pipe has closed: the app, and all it started, closed
    /// their ends.
    output_closed: bool,
}

impl App {
    /// Starts the app.
    ///
    /// # Errors
    ///
    /// If it couldn't start.
    pub fn spawn(command: &AppCommand<'_>) -> io::Result<Self> {
        let [program, args @ ..] = command.argv else {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "the app's command is empty",
            ));
        };
        let (reader, writer) = pipe_with(PipeFlags::CLOEXEC)?;
        // The automation tool's end never blocks; the app's does, as a program's
        // output does.
        ioctl_fionbio(&reader, true)?;
        let mut process = Command::new(program);
        process
            .args(args)
            .env_clear()
            .envs(command.env.iter().map(|(name, value)| (name, value)))
            .stdin(Stdio::null())
            .stdout(Stdio::from(writer.try_clone()?))
            .stderr(Stdio::from(writer))
            .process_group(0);
        crate::child::dies_with_automation(&mut process);
        if let Some(cwd) = command.cwd {
            process.current_dir(cwd);
        }
        let mut child = process.spawn()?;
        // The pipe's writing ends are the app's alone now.
        drop(process);
        // The app is the automation tool's child, unreaped until it is waited for, so
        // its pid is its own until then.
        let pidfd = match pidfd_open(Pid::from_child(&child), PidfdFlags::empty()) {
            Ok(pidfd) => pidfd,
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(error.into());
            }
        };
        Ok(Self {
            child,
            pidfd,
            output: File::from(reader),
            output_closed: false,
        })
    }

    pub fn pid(&self) -> u32 {
        self.child.id()
    }

    /// What the event loop polls for the app's output, until it has closed.
    pub fn output_fd(&self) -> BorrowedFd<'_> {
        self.output.as_fd()
    }

    /// What the event loop polls for the app's exit.
    pub fn exit_fd(&self) -> BorrowedFd<'_> {
        self.pidfd.as_fd()
    }

    /// What the app wrote that is yet to be read, all of it.
    pub fn read_output(&mut self) -> Vec<u8> {
        let mut output = Vec::new();
        let mut buffer = [0_u8; 8192];
        while !self.output_closed {
            match self.output.read(&mut buffer) {
                Ok(0) => self.output_closed = true,
                Ok(count) => output.extend_from_slice(&buffer[..count]),
                Err(error) if error.kind() == io::ErrorKind::Interrupted => {}
                // Nothing more for now.
                Err(_) => break,
            }
        }
        output
    }

    /// Whether the pipe has closed, so there's no more to read.
    pub fn output_closed(&self) -> bool {
        self.output_closed
    }

    /// How the app exited, once it has, which reaps it.
    pub fn exit_status(&mut self) -> Option<ExitStatus> {
        self.child.try_wait().ok().flatten()
    }

    /// Kills the app and every process in its group, which may have gone.
    pub fn kill(&self) {
        let _ = kill_process_group(Pid::from_child(&self.child), Signal::KILL);
    }
}

impl Drop for App {
    fn drop(&mut self) {
        self.kill();
        // Killed, it goes at once: reaped, it leaves no zombie behind.
        let _ = self.child.wait();
    }
}
