//! `serve --stdio`, as the program that starts the driver sees it: requests
//! written to its input, replies read from its output, one per line.

use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdout, Command, Stdio};

/// The driver, serving on its standard input and output.
fn serve() -> (Child, BufReader<ChildStdout>) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_rngtk-driver"))
        .args(["serve", "--stdio"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let stdout = BufReader::new(child.stdout.take().unwrap());
    (child, stdout)
}

/// Writes a request and reads the line that replies to it.
fn request(child: &mut Child, stdout: &mut BufReader<ChildStdout>, line: &str) -> String {
    let stdin = child.stdin.as_mut().unwrap();
    writeln!(stdin, "{line}").unwrap();
    let mut reply = String::new();
    stdout.read_line(&mut reply).unwrap();
    reply
}

#[test]
fn shutdown_replies_then_exits() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "shutdown", "params": {}}"#,
    );
    assert_eq!(reply, "{\"id\":1,\"result\":{}}\n");
    assert!(child.wait().unwrap().success());
}

#[test]
fn a_request_it_cannot_read_gets_an_error_and_it_goes_on() {
    let (mut child, mut stdout) = serve();
    let reply = request(&mut child, &mut stdout, "not json");
    assert!(
        reply.starts_with(r#"{"id":null,"error":{"code":"invalid-request""#),
        "{reply}"
    );
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert_eq!(reply, "{\"id\":2,\"result\":{}}\n");
    assert!(child.wait().unwrap().success());
}

#[test]
fn it_exits_once_its_input_ends() {
    let (mut child, _stdout) = serve();
    drop(child.stdin.take());
    assert!(child.wait().unwrap().success());
}
