// What `npm create react-native-gtk` asks, and what it makes of the answers, in a
// real terminal, through Python's pty module, and without one. It installs
// nothing (--no-install).
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, describe, it} from 'node:test';

const CREATE = path.resolve(import.meta.dirname, '../index.js');
const ENTER = '\r';
const CTRL_C = '\u0003';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-create-test-'));
after(() => fs.rmSync(root, {recursive: true}));

// Runs a command in a terminal, waiting for each text in `script` before it types
// what goes with it, and prints what the terminal showed.
const TERMINAL = `
import fcntl, json, os, pty, select, struct, sys, termios, time
command, script = json.loads(sys.argv[1])
pid, fd = pty.fork()
if pid == 0:
    # A new terminal has no size, which leaves no room for text.
    fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))
    os.execvp(command[0], command)
seen = b""
start = 0
deadline = time.time() + 10
while time.time() < deadline:
    ready, _, _ = select.select([fd], [], [], 0.1)
    if ready:
        try:
            data = os.read(fd, 65536)
        except OSError:
            break
        if not data:
            break
        seen += data
    if script and script[0][0].encode() in seen[start:]:
        start = len(seen)
        time.sleep(0.1)
        os.write(fd, script.pop(0)[1].encode())
if time.time() >= deadline:
    os.kill(pid, 9)
_, status = os.waitpid(pid, 0)
sys.stdout.write(seen.decode(errors="replace"))
sys.exit(os.waitstatus_to_exitcode(status))
`;

function inTerminal(args: string[], script: [string, string][]) {
  const cwd = fs.mkdtempSync(path.join(root, 'terminal-'));
  const result = spawnSync(
    'python3',
    [
      '-c',
      TERMINAL,
      JSON.stringify([['node', CREATE, '--no-install', ...args], script]),
    ],
    {cwd, encoding: 'utf8', env: {...process.env, TERM: 'xterm-256color'}},
  );
  return {cwd, output: result.stdout, status: result.status};
}

function withoutTerminal(args: string[]) {
  const cwd = fs.mkdtempSync(path.join(root, 'plain-'));
  const result = spawnSync('node', [CREATE, '--no-install', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return {cwd, ...result};
}

const applicationId = (cwd: string, name: string) =>
  JSON.parse(fs.readFileSync(path.join(cwd, name, 'app.json'), 'utf8')).gtk
    ?.applicationId ??
  JSON.parse(fs.readFileSync(path.join(cwd, name, 'app.json'), 'utf8'))
    .applicationId;

const hasPython =
  spawnSync('python3', ['--version'], {stdio: 'ignore'}).status === 0;

describe('in a terminal', {skip: !hasPython}, () => {
  it('asks for the name and the application ID', () => {
    const {cwd, output, status} = inTerminal(
      [],
      [
        ['called?', `Notes${ENTER}`],
        ['application ID?', `com.example.Notes${ENTER}`],
      ],
    );
    assert.equal(status, 0, output);
    assert.match(output, /Let's make a native Linux app!/);
    assert.match(output, /Notes is ready/);
    assert.equal(applicationId(cwd, 'Notes'), 'com.example.Notes');
  });

  it('takes the defaults on Enter', () => {
    const {cwd, output, status} = inTerminal(
      [],
      [
        ['called?', ENTER],
        ['application ID?', ENTER],
      ],
    );
    assert.equal(status, 0, output);
    assert.equal(applicationId(cwd, 'MyApp'), 'org.example.MyApp');
  });

  it('asks only for what the arguments leave out', () => {
    const {cwd, output, status} = inTerminal(
      ['Notes'],
      [['application ID?', `com.example.Notes${ENTER}`]],
    );
    assert.equal(status, 0, output);
    assert.doesNotMatch(output, /called\?/);
    assert.equal(applicationId(cwd, 'Notes'), 'com.example.Notes');
  });

  it('asks again after an answer it cannot use', () => {
    const {cwd, output, status} = inTerminal(
      [],
      [
        ['called?', `1 bad${ENTER}`],
        ["can't name an app", `\u0015Notes${ENTER}`],
        ['application ID?', `nodots${ENTER}`],
        ['is no application ID', `\u0015com.example.Notes${ENTER}`],
      ],
    );
    assert.equal(status, 0, output);
    assert.equal(applicationId(cwd, 'Notes'), 'com.example.Notes');
  });

  it('creates nothing when cancelled', () => {
    const {cwd, output, status} = inTerminal([], [['called?', CTRL_C]]);
    assert.equal(status, 0, output);
    assert.match(output, /No app this time/);
    assert.deepEqual(fs.readdirSync(cwd), []);
  });

  it('asks nothing with --yes', () => {
    const {cwd, output, status} = inTerminal(['Notes', '--yes'], []);
    assert.equal(status, 0, output);
    assert.doesNotMatch(output, /know it by\?/);
    assert.equal(applicationId(cwd, 'Notes'), 'org.example.Notes');
  });
});

describe('without a terminal', () => {
  it('asks nothing, and takes the defaults', () => {
    const {cwd, status, stdout} = withoutTerminal(['Notes']);
    assert.equal(status, 0);
    assert.match(stdout, /Created Notes/);
    assert.equal(applicationId(cwd, 'Notes'), 'org.example.Notes');
  });

  it('leaves nothing of the template in what it names', () => {
    const {cwd} = withoutTerminal(['PaperPlane']);
    const manifest = fs.readFileSync(
      path.join(cwd, 'PaperPlane/package.json'),
      'utf8',
    );
    assert.equal(JSON.parse(manifest).name, 'paperplane');
    const files = fs.readdirSync(path.join(cwd, 'PaperPlane'), {
      recursive: true,
      encoding: 'utf8',
      withFileTypes: false,
    });
    for (const file of files) {
      const full = path.join(cwd, 'PaperPlane', file);
      if (fs.statSync(full).isFile()) {
        assert.doesNotMatch(fs.readFileSync(full, 'utf8'), /helloworld/i, file);
      }
    }
  });

  it('needs a name, without --yes', () => {
    const {cwd, status, stderr} = withoutTerminal([]);
    assert.equal(status, 1);
    assert.match(stderr, /Usage:/);
    assert.deepEqual(fs.readdirSync(cwd), []);
  });

  it('refuses what it cannot use', () => {
    assert.match(withoutTerminal(['1 bad']).stderr, /can't name an app/);
    assert.match(
      withoutTerminal(['Notes', '--application-id=nodots']).stderr,
      /is no application ID/,
    );
  });
});

describe('when installing fails', () => {
  it('leaves nothing behind, so trying again works', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'failing-'));
    const bin = fs.mkdtempSync(path.join(root, 'bin-'));
    fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\nexit 1\n', {mode: 0o755});
    const {status} = spawnSync('node', [CREATE, 'Notes'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {...process.env, PATH: `${bin}:${process.env.PATH}`},
    });
    assert.equal(status, 1);
    assert.deepEqual(fs.readdirSync(cwd), []);
  });
});
