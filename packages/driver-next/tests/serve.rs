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

/// A `launch` request for a shell command, which never shows a window.
fn launch_shell(id: u32, script: &str, timeout_ms: u32) -> String {
    serde_json::json!({
        "id": id,
        "method": "launch",
        "params": {
            "argv": ["/bin/sh", "-c", script],
            "env": {"PATH": "/usr/bin:/bin"},
            "window": "fullscreen",
            "output": {"width": 800, "height": 600},
            "timeoutMs": timeout_ms,
        },
    })
    .to_string()
}

/// A reply's error: its code and message.
fn error_of(reply: &str) -> (String, String) {
    let reply: serde_json::Value = serde_json::from_str(reply).unwrap();
    let error = &reply["error"];
    (
        error["code"].as_str().unwrap().to_owned(),
        error["message"].as_str().unwrap().to_owned(),
    )
}

#[test]
fn an_app_that_exits_before_its_window_fails_with_its_log() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        &launch_shell(1, "echo hello; exit 3", 20_000),
    );
    let (code, message) = error_of(&reply);
    assert_eq!(code, "app-exited");
    assert!(message.contains("exit status: 3"), "{message}");
    assert!(message.ends_with("Its log ends:\nhello"), "{message}");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn an_app_whose_window_does_not_show_times_out_and_another_can_launch() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        &launch_shell(1, "echo waiting; sleep 30", 300),
    );
    let (code, message) = error_of(&reply);
    assert_eq!(code, "timeout");
    assert!(message.ends_with("Its log ends:\nwaiting"), "{message}");
    // The first has gone with its compositor, so another can launch.
    let reply = request(&mut child, &mut stdout, &launch_shell(2, "exit 0", 20_000));
    assert_eq!(error_of(&reply).0, "app-exited");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 3, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn requests_for_the_app_fail_when_none_runs() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "screenshot", "params": {"file": "/dev/null", "area": "window"}}"#,
    );
    assert_eq!(error_of(&reply).0, "not-running");
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "window", "params": {}}"#,
    );
    assert_eq!(error_of(&reply).0, "not-running");
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 3, "method": "windows", "params": {}}"#,
    );
    assert_eq!(error_of(&reply).0, "not-running");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 4, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn hello_says_the_protocol_and_the_methods() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "hello", "params": {}}"#,
    );
    let reply: serde_json::Value = serde_json::from_str(&reply).unwrap();
    assert_eq!(reply["result"]["protocol"], 1);
    assert_eq!(reply["result"]["driver"], env!("CARGO_PKG_VERSION"));
    let methods = reply["result"]["methods"].as_array().unwrap();
    for method in ["hello", "subscribe", "launch", "tree", "shutdown"] {
        assert!(methods.iter().any(|each| each == method), "{method}");
    }
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn an_app_launched_with_accessibility_runs_on_a_bus_with_the_registry() {
    let (mut child, mut stdout) = serve();
    // The app asks its bus whether the registry is on it, and exits.
    let script = "echo \"$GTK_A11Y\"; gdbus call --address \"$AT_SPI_BUS_ADDRESS\" \
                  --dest org.freedesktop.DBus --object-path /org/freedesktop/DBus \
                  --method org.freedesktop.DBus.NameHasOwner org.a11y.atspi.Registry";
    let mut launch: serde_json::Value =
        serde_json::from_str(&launch_shell(1, script, 20_000)).unwrap();
    launch["params"]["accessibility"] = true.into();
    let reply = request(&mut child, &mut stdout, &launch.to_string());
    let (code, message) = error_of(&reply);
    assert_eq!(code, "app-exited");
    assert!(
        message.ends_with("Its log ends:\natspi\n(true,)"),
        "{message}"
    );
    // Its bus has gone with it: another launch starts one of its own.
    let reply = request(
        &mut child,
        &mut stdout,
        &launch.to_string().replace("\"id\":1", "\"id\":2"),
    );
    assert!(error_of(&reply).1.ends_with("(true,)"), "{reply}");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 3, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn a_tree_fails_when_no_app_runs() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "tree", "params": {"format": "text"}}"#,
    );
    assert_eq!(error_of(&reply).0, "not-running");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}
