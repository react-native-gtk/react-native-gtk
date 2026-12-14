//! `rngtk-automation`: runs React Native GTK apps on a headless desktop of their
//! own, and drives them with a person's mouse, keyboard and finger. Programs
//! drive it through its protocol (protocol.rs): on standard input and output
//! (`serve --stdio`), as the tests' harness does, or on a Unix socket, as a
//! session that an agent's commands connect to (`serve --socket`).

mod accessibility;
mod actions;
mod app;
mod automation;
mod bus;
mod child;
mod compositor;
mod desktop;
mod gestures;
mod keys;
mod launch;
mod log;
mod low_memory;
mod mutter;
mod png;
mod portal;
mod profiler;
mod protocol;
mod recording;
mod server;
mod settle;
mod wait;

use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Duration;

use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(name = "rngtk-automation", version, about)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Answers the automation tool's protocol: a JSON request on each line, a JSON reply
    /// on each line
    Serve {
        /// On standard input and output, until `shutdown` or the end of the
        /// input
        #[arg(long, conflicts_with = "socket", required_unless_present = "socket")]
        stdio: bool,
        /// On a Unix socket at this path, as a session, until `shutdown` or
        /// until nobody has spoken to it for its idle time
        #[arg(long, value_name = "PATH")]
        socket: Option<PathBuf>,
        /// How many minutes a session serves without a request before it
        /// stops, and its app with it
        #[arg(
            long,
            value_name = "MINUTES",
            default_value_t = 60,
            requires = "socket"
        )]
        idle_timeout: u64,
    },
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    let result = match cli.command {
        Command::Serve {
            socket: Some(socket),
            idle_timeout,
            ..
        } => server::serve_socket(&socket, Duration::from_secs(idle_timeout * 60)),
        Command::Serve { .. } => server::serve_stdio(),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}
