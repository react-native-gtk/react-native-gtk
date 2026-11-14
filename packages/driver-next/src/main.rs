//! `rngtk-driver`: runs React Native GTK apps on a headless desktop of their
//! own, and drives them with a person's mouse, keyboard and finger. Programs
//! drive it through its protocol (protocol.rs), on standard input and output
//! (`serve --stdio`).

mod accessibility;
mod actions;
mod app;
mod child;
mod compositor;
mod desktop;
mod driver;
mod gestures;
mod keys;
mod launch;
mod log;
mod png;
mod protocol;
mod server;
mod settle;

use std::process::ExitCode;

use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(name = "rngtk-driver", version, about)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Answers the driver's protocol: a JSON request on each line, a JSON reply
    /// on each line
    Serve {
        /// On standard input and output, until `shutdown` or the end of the
        /// input
        #[arg(long, required = true)]
        stdio: bool,
    },
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    let result = match cli.command {
        Command::Serve { stdio: _ } => server::serve_stdio(),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}
