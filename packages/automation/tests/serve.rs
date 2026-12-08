//! `serve --stdio`, as the program that starts the automation tool sees it: requests
//! written to its input, replies read from its output, one per line.

use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdout, Command, Stdio};

/// The automation tool, serving on its standard input and output.
fn serve() -> (Child, BufReader<ChildStdout>) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_rngtk-automation"))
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
        r#"{"id": 1, "method": "screenshot", "params": {"area": "window"}}"#,
    );
    assert_eq!(error_of(&reply).0, "not-running");
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "act", "params": {"actions": []}}"#,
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
fn hello_says_the_protocol_and_the_automation() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "hello", "params": {}}"#,
    );
    let reply: serde_json::Value = serde_json::from_str(&reply).unwrap();
    assert_eq!(reply["result"]["protocol"], 1);
    assert_eq!(reply["result"]["automation"], env!("CARGO_PKG_VERSION"));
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
    // The app calls the registry, which its bus starts, and exits.
    let script = "echo \"$GTK_A11Y\"; gdbus call --address \"$AT_SPI_BUS_ADDRESS\" \
                  --dest org.a11y.atspi.Registry --object-path /org/a11y/atspi/registry \
                  --method org.freedesktop.DBus.Peer.Ping";
    let mut launch: serde_json::Value =
        serde_json::from_str(&launch_shell(1, script, 20_000)).unwrap();
    launch["params"]["accessibility"] = true.into();
    let reply = request(&mut child, &mut stdout, &launch.to_string());
    let (code, message) = error_of(&reply);
    assert_eq!(code, "app-exited");
    assert!(message.ends_with("Its log ends:\natspi\n()"), "{message}");
    // Its bus has gone with it: another launch starts one of its own.
    let reply = request(
        &mut child,
        &mut stdout,
        &launch.to_string().replace("\"id\":1", "\"id\":2"),
    );
    assert!(error_of(&reply).1.ends_with("atspi\n()"), "{reply}");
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

/// Writes a line of input without reading a reply.
fn send(child: &mut Child, line: &str) {
    writeln!(child.stdin.as_mut().unwrap(), "{line}").unwrap();
}

/// Reads the next line of output.
fn read(stdout: &mut BufReader<ChildStdout>) -> serde_json::Value {
    let mut line = String::new();
    stdout.read_line(&mut line).unwrap();
    serde_json::from_str(&line).unwrap()
}

#[test]
fn an_app_runs_on_the_desktop_with_its_languages_and_the_callers_environment() {
    let (mut child, mut stdout) = serve();
    let script = "echo \"$GTK_A11Y $LANGUAGE $FOO $GSETTINGS_BACKEND\"; \
                  test -d \"$HOME\" && echo home";
    let mut launch: serde_json::Value =
        serde_json::from_str(&launch_shell(1, script, 20_000)).unwrap();
    launch["params"]["env"]["FOO"] = "bar".into();
    launch["params"]["languages"] = "de:fr".into();
    let reply = request(&mut child, &mut stdout, &launch.to_string());
    let (code, message) = error_of(&reply);
    assert_eq!(code, "app-exited");
    assert!(
        message.ends_with("Its log ends:\nnone de:fr bar memory\nhome"),
        "{message}"
    );
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn an_app_without_window_shadows_has_a_stylesheet_that_leaves_them_out() {
    let (mut child, mut stdout) = serve();
    let mut launch: serde_json::Value = serde_json::from_str(&launch_shell(
        1,
        "cat \"$XDG_CONFIG_HOME/gtk-4.0/gtk.css\"",
        20_000,
    ))
    .unwrap();
    launch["params"]["windowShadows"] = false.into();
    let reply = request(&mut child, &mut stdout, &launch.to_string());
    let (code, message) = error_of(&reply);
    assert_eq!(code, "app-exited");
    assert!(
        message.ends_with("Its log ends:\nwindow.csd { box-shadow: none; }"),
        "{message}"
    );
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn settings_need_the_portal_that_answers_them() {
    let (mut child, mut stdout) = serve();
    let mut launch: serde_json::Value =
        serde_json::from_str(&launch_shell(1, "sleep 5", 20_000)).unwrap();
    launch["params"]["portal"] = false.into();
    launch["params"]["settings"] = serde_json::json!({"colorScheme": "dark"});
    let reply = request(&mut child, &mut stdout, &launch.to_string());
    assert_eq!(error_of(&reply).0, "portal");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn wait_log_answers_once_the_app_logs_while_the_launch_waits() {
    let (mut child, mut stdout) = serve();
    send(
        &mut child,
        &launch_shell(1, "echo starting; sleep 0.3; echo ready; sleep 5", 2_000),
    );
    send(
        &mut child,
        r#"{"id": 2, "method": "waitLog", "params": {"text": "ready", "from": 0}}"#,
    );
    let found = read(&mut stdout);
    assert_eq!(found["id"], 2);
    assert_eq!(found["result"]["end"], "starting\nready".len());
    // Not again after where it was found: the launch fails first, and the
    // wait with it.
    send(
        &mut child,
        r#"{"id": 3, "method": "waitLog", "params": {"text": "ready", "from": 14}}"#,
    );
    let launch = read(&mut stdout);
    assert_eq!(launch["id"], 1);
    assert_eq!(launch["error"]["code"], "timeout");
    let wait = read(&mut stdout);
    assert_eq!(wait["id"], 3);
    assert_eq!(wait["error"]["code"], "app-exited");
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 4, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn wait_exit_says_how_the_app_exited() {
    let (mut child, mut stdout) = serve();
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "waitExit", "params": {}}"#,
    );
    assert_eq!(error_of(&reply).0, "not-running");
    // Runs while it is waited for, then exits.
    send(&mut child, &launch_shell(2, "sleep 0.5; exit 7", 20_000));
    send(
        &mut child,
        r#"{"id": 3, "method": "waitExit", "params": {}}"#,
    );
    let mut replies = [read(&mut stdout), read(&mut stdout)];
    replies.sort_by_key(|reply| reply["id"].as_u64());
    assert_eq!(replies[0]["error"]["code"], "app-exited");
    assert_eq!(replies[1]["result"]["code"], 7);
    assert_eq!(replies[1]["result"]["killed"], false);
    request(
        &mut child,
        &mut stdout,
        r#"{"id": 4, "method": "shutdown", "params": {}}"#,
    );
    assert!(child.wait().unwrap().success());
}

#[test]
fn a_killed_automation_leaves_no_app_running() {
    let (mut child, mut stdout) = serve();
    send(
        &mut child,
        &launch_shell(1, "echo \"$$\"; exec sleep 30", 20_000),
    );
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 2, "method": "waitLog", "params": {"text": "\n", "from": 0}}"#,
    );
    assert!(reply.contains("\"result\""), "{reply}");
    let logs = request(
        &mut child,
        &mut stdout,
        r#"{"id": 3, "method": "logs", "params": {"from": 0}}"#,
    );
    let logs: serde_json::Value = serde_json::from_str(&logs).unwrap();
    let pid = logs["result"]["text"].as_str().unwrap().trim().to_owned();
    let app = std::path::PathBuf::from(format!("/proc/{pid}"));
    assert!(app.exists());
    child.kill().unwrap();
    child.wait().unwrap();
    for _ in 0..100 {
        // Gone, or a zombie that init reaps.
        let state = std::fs::read_to_string(app.join("stat")).unwrap_or_default();
        if state.is_empty() || state.contains(") Z ") {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    panic!("the app outlived the automation tool");
}

/// The automation tool, serving on its standard input and output, with `runtime_dir`
/// as the user's runtime directory, once it has made its desktop there.
fn serve_in(runtime_dir: &std::path::Path) -> (Child, BufReader<ChildStdout>) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_rngtk-automation"))
        .args(["serve", "--stdio"])
        .env("XDG_RUNTIME_DIR", runtime_dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut stdout = BufReader::new(child.stdout.take().unwrap());
    // It makes its desktop before it serves.
    let reply = request(
        &mut child,
        &mut stdout,
        r#"{"id": 1, "method": "hello", "params": {}}"#,
    );
    assert!(reply.contains("\"result\""), "{reply}");
    (child, stdout)
}

/// The desktop of the automation tool `child` in `runtime_dir`.
fn desktop_of(runtime_dir: &std::path::Path, child: &Child) -> std::path::PathBuf {
    runtime_dir.join(format!("rngtk-automation/desktops/{}", child.id()))
}

#[test]
fn a_new_automation_removes_the_desktops_of_automations_that_were_killed() {
    let runtime_dir = std::env::temp_dir().join(format!(
        "rngtk-automation-test-desktops-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&runtime_dir);
    std::fs::create_dir_all(&runtime_dir).unwrap();

    let (mut killed, _stdout) = serve_in(&runtime_dir);
    let killed_desktop = desktop_of(&runtime_dir, &killed);
    killed.kill().unwrap();
    killed.wait().unwrap();
    assert!(
        killed_desktop.is_dir(),
        "a killed automation tool can't remove it"
    );

    let (mut running, _stdout) = serve_in(&runtime_dir);
    let running_desktop = desktop_of(&runtime_dir, &running);
    let (mut other, _other_stdout) = serve_in(&runtime_dir);
    assert!(!killed_desktop.exists());
    assert!(
        running_desktop.is_dir(),
        "a running automation tool's stays"
    );

    // Stopped by a signal, an automation tool removes its own.
    let pid = rustix::process::Pid::from_child(&running);
    rustix::process::kill_process(pid, rustix::process::Signal::TERM).unwrap();
    assert!(running.wait().unwrap().success());
    assert!(!running_desktop.exists());

    drop(other.stdin.take());
    assert!(other.wait().unwrap().success());
    assert!(!desktop_of(&runtime_dir, &other).exists());
    std::fs::remove_dir_all(&runtime_dir).unwrap();
}

/// The automation tool, serving as a session on a socket in a directory of its own,
/// named after `name`, once it says it listens.
fn session(name: &str) -> (Child, std::path::PathBuf) {
    let dir = std::env::temp_dir().join(format!(
        "rngtk-automation-test-{name}-{}",
        std::process::id()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    let socket = dir.join("session.socket");
    let mut session = Command::new(env!("CARGO_BIN_EXE_rngtk-automation"))
        .args(["serve", "--socket"])
        .arg(&socket)
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut line = String::new();
    BufReader::new(session.stdout.take().unwrap())
        .read_line(&mut line)
        .unwrap();
    assert_eq!(line, "listening\n");
    (session, socket)
}

/// A connection to the session at `socket`.
fn connect(socket: &std::path::Path) -> std::os::unix::net::UnixStream {
    std::os::unix::net::UnixStream::connect(socket).unwrap()
}

/// Shuts the session at `socket` down, and removes its directory.
fn shut_down(mut session: Child, socket: &std::path::Path) {
    let mut stream = connect(socket);
    writeln!(
        stream,
        r#"{{"id": 0, "method": "shutdown", "params": {{}}}}"#
    )
    .unwrap();
    let mut reply = String::new();
    BufReader::new(&stream).read_line(&mut reply).unwrap();
    assert_eq!(reply, "{\"id\":0,\"result\":{}}\n");
    assert!(session.wait().unwrap().success());
    assert!(!socket.exists(), "the socket outlived the session");
    let _ = std::fs::remove_dir_all(socket.parent().unwrap());
}

#[test]
fn a_session_answers_each_connection_on_its_socket_until_shutdown() {
    let (session, socket) = session("connections");
    // Each connection is a command of its own, with its requests.
    for id in 1..=2 {
        let mut stream = connect(&socket);
        writeln!(
            stream,
            r#"{{"id": {id}, "method": "hello", "params": {{}}}}"#
        )
        .unwrap();
        let mut reply = String::new();
        BufReader::new(&stream).read_line(&mut reply).unwrap();
        assert!(
            reply.starts_with(&format!(r#"{{"id":{id},"result":{{"#)),
            "{reply}"
        );
    }
    shut_down(session, &socket);
}

#[test]
fn a_connection_that_reads_no_replies_holds_up_no_other() {
    let (session, socket) = session("unread");
    // More replies than the connection's buffers hold, none of them read.
    let mut unread = connect(&socket);
    unread
        .set_write_timeout(Some(std::time::Duration::from_secs(5)))
        .unwrap();
    for id in 1..=20_000 {
        writeln!(
            unread,
            r#"{{"id": {id}, "method": "hello", "params": {{}}}}"#
        )
        .unwrap();
    }
    let mut stream = connect(&socket);
    stream
        .set_read_timeout(Some(std::time::Duration::from_secs(5)))
        .unwrap();
    writeln!(stream, r#"{{"id": 1, "method": "hello", "params": {{}}}}"#).unwrap();
    let mut reply = String::new();
    BufReader::new(&stream).read_line(&mut reply).unwrap();
    assert!(reply.starts_with(r#"{"id":1,"result":{"#), "{reply}");
    shut_down(session, &socket);
    drop(unread);
}
