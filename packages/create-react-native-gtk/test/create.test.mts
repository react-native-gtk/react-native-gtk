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
    ['-c', TERMINAL, JSON.stringify([['node', CREATE, '--no-install', ...args], script])],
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

const appJson = (cwd: string, name: string) =>
  JSON.parse(fs.readFileSync(path.join(cwd, name, 'app.json'), 'utf8'));

const applicationId = (cwd: string, name: string) => appJson(cwd, name).gtk.applicationId;

const displayName = (cwd: string, name: string) => appJson(cwd, name).displayName;

const hasPython = spawnSync('python3', ['--version'], {stdio: 'ignore'}).status === 0;

describe('in a terminal', {skip: !hasPython}, () => {
  it("asks only for the app's name, and names the project after it", () => {
    const {cwd, output, status} = inTerminal(
      [],
      [["What's your app called?", `Marco's Notes${ENTER}`]],
    );
    assert.equal(status, 0, output);
    assert.match(output, /React Native GTK/);
    assert.match(output, /Marco's Notes is ready/);
    assert.equal(displayName(cwd, 'marcos-notes'), "Marco's Notes");
    assert.equal(applicationId(cwd, 'marcos-notes'), 'org.example.MarcosNotes');
    assert.equal(appJson(cwd, 'marcos-notes').gtk.flatpak, undefined);
  });

  it('takes the default on Enter', () => {
    const {cwd, output, status} = inTerminal([], [["What's your app called?", ENTER]]);
    assert.equal(status, 0, output);
    assert.equal(displayName(cwd, 'my-app'), 'My App');
    assert.equal(applicationId(cwd, 'my-app'), 'org.example.MyApp');
    assert.match(output, /before you publish it/);
  });

  it('asks nothing when the arguments name the app', () => {
    const {cwd, output, status} = inTerminal(['Notes'], []);
    assert.equal(status, 0, output);
    assert.doesNotMatch(output, /\?/);
    assert.equal(displayName(cwd, 'Notes'), 'Notes');
  });

  it('asks again after a name it cannot use', () => {
    const {cwd, output, status} = inTerminal(
      [],
      [
        ["What's your app called?", `1 bad${ENTER}`],
        ["can't name an app", `\u0015Notes${ENTER}`],
      ],
    );
    assert.equal(status, 0, output);
    assert.equal(applicationId(cwd, 'Notes'), 'org.example.Notes');
  });

  it('creates nothing when cancelled', () => {
    const {cwd, output, status} = inTerminal([], [["What's your app called?", CTRL_C]]);
    assert.equal(status, 0, output);
    assert.match(output, /No app this time/);
    assert.deepEqual(fs.readdirSync(cwd), []);
  });

  it('asks nothing with --yes', () => {
    const {cwd, output, status} = inTerminal(['--yes'], []);
    assert.equal(status, 0, output);
    assert.doesNotMatch(output, /\?/);
    assert.equal(applicationId(cwd, 'my-app'), 'org.example.MyApp');
  });
});

describe('without a terminal', () => {
  it('asks nothing, and takes the defaults', () => {
    const {cwd, status, stdout} = withoutTerminal(['Notes']);
    assert.equal(status, 0);
    assert.match(stdout, /Created Notes/);
    assert.equal(displayName(cwd, 'Notes'), 'Notes');
    assert.equal(applicationId(cwd, 'Notes'), 'org.example.Notes');
    assert.equal(appJson(cwd, 'Notes').gtk.flatpak, undefined);
  });

  it('takes the names and the application ID it is given', () => {
    const {cwd, status, stdout} = withoutTerminal([
      'notes',
      `--display-name=Marco's "Notes"`,
      '--application-id=com.example.Notes',
    ]);
    assert.equal(status, 0);
    assert.equal(displayName(cwd, 'notes'), `Marco's "Notes"`);
    assert.equal(applicationId(cwd, 'notes'), 'com.example.Notes');
    assert.doesNotMatch(stdout, /before you publish it/);
  });

  it("builds with the system's libraries with --no-flatpak, in app.json", () => {
    const {cwd, status} = withoutTerminal(['Notes', '--no-flatpak']);
    assert.equal(status, 0);
    assert.equal(appJson(cwd, 'Notes').gtk.flatpak, false);
    assert.equal(applicationId(cwd, 'Notes'), 'org.example.Notes');
  });

  it("names the app from the project's words", () => {
    for (const [name, words] of [
      ['photo-album', 'Photo Album'],
      ['photo_album', 'Photo Album'],
      ['PhotoAlbum', 'Photo Album'],
    ]) {
      const {cwd} = withoutTerminal([name]);
      assert.equal(displayName(cwd, name), words);
      assert.equal(applicationId(cwd, name), 'org.example.PhotoAlbum');
      const manifest = fs.readFileSync(path.join(cwd, name, 'package.json'), 'utf8');
      assert.equal(JSON.parse(manifest).name, name.toLowerCase());
    }
  });

  it('names the project from the words of a name people see', () => {
    const {cwd, status} = withoutTerminal(['Café Ölé 2']);
    assert.equal(status, 0);
    assert.equal(displayName(cwd, 'cafe-ole-2'), 'Café Ölé 2');
    assert.equal(applicationId(cwd, 'cafe-ole-2'), 'org.example.CafeOle2');
  });

  it('creates the app in the current directory with ., if it is empty', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'photo-album-'));
    const project = path.basename(cwd);
    const result = spawnSync('node', [CREATE, '--no-install', '.'], {cwd, encoding: 'utf8'});
    assert.equal(result.status, 0, result.stderr);
    const manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));
    assert.equal(manifest.name, project.toLowerCase());
    assert.doesNotMatch(result.stdout, /cd /);

    const again = spawnSync('node', [CREATE, '--no-install', '.'], {cwd, encoding: 'utf8'});
    assert.equal(again.status, 1);
    assert.match(again.stderr, /isn't empty/);
    assert.ok(fs.existsSync(path.join(cwd, 'package.json')));
  });

  it('leaves nothing of the template in what it names', () => {
    const {cwd} = withoutTerminal(['photo-album', '--no-git']);
    const manifest = fs.readFileSync(path.join(cwd, 'photo-album/package.json'), 'utf8');
    assert.equal(JSON.parse(manifest).name, 'photo-album');
    const files = fs.readdirSync(path.join(cwd, 'photo-album'), {
      recursive: true,
      encoding: 'utf8',
      withFileTypes: false,
    });
    for (const file of files) {
      const full = path.join(cwd, 'photo-album', file);
      if (fs.statSync(full).isFile()) {
        assert.doesNotMatch(fs.readFileSync(full, 'utf8'), /hello[- ]?world/i, file);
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
    assert.match(withoutTerminal(['Notes', '--display-name= ']).stderr, /needs a name people see/);
    assert.match(
      withoutTerminal(['Notes', '--application-id=nodots']).stderr,
      /is no application ID/,
    );
  });
});

const hasGit = spawnSync('git', ['--version'], {stdio: 'ignore'}).status === 0;

describe('Git', {skip: !hasGit}, () => {
  const identity = {
    GIT_AUTHOR_NAME: 'Ada',
    GIT_AUTHOR_EMAIL: 'ada@example.org',
    GIT_COMMITTER_NAME: 'Ada',
    GIT_COMMITTER_EMAIL: 'ada@example.org',
  };
  const create = (cwd: string, args: string[], env: Record<string, string> = identity) =>
    spawnSync('node', [CREATE, '--no-install', ...args], {
      cwd,
      encoding: 'utf8',
      env: {...process.env, ...env},
    });
  const gitIn = (cwd: string, ...args: string[]) =>
    spawnSync('git', args, {cwd, encoding: 'utf8'}).stdout.trim();

  it('makes the app a repository, with what it wrote as its first commit', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'git-'));
    assert.equal(create(cwd, ['Notes']).status, 0);
    const app = path.join(cwd, 'Notes');
    assert.equal(gitIn(app, 'log', '--format=%s'), 'Initial commit');
    assert.equal(gitIn(app, 'status', '--porcelain'), '');
  });

  it('makes none in a repository, or with --no-git', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'in-repository-'));
    spawnSync('git', ['init', '--quiet'], {cwd});
    assert.equal(create(cwd, ['Notes']).status, 0);
    assert.ok(!fs.existsSync(path.join(cwd, 'Notes/.git')));

    const plain = fs.mkdtempSync(path.join(root, 'no-git-'));
    assert.equal(create(plain, ['Notes', '--no-git']).status, 0);
    assert.ok(!fs.existsSync(path.join(plain, 'Notes/.git')));
  });
});

describe('on a machine without Flatpak', () => {
  it('says the app needs it, and where to get it', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'no-flatpak-'));
    const bin = fs.mkdtempSync(path.join(root, 'empty-bin-'));
    const result = spawnSync(process.execPath, [CREATE, '--no-install', 'Notes'], {
      cwd,
      encoding: 'utf8',
      env: {...process.env, PATH: bin},
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      result.stdout,
      /Flatpak, which isn't installed: see https:\/\/flatpak.org\/setup\//,
    );
    const withoutFlatpak = spawnSync(
      process.execPath,
      [CREATE, '--no-install', 'Other', '--no-flatpak'],
      {cwd, encoding: 'utf8', env: {...process.env, PATH: bin}},
    );
    assert.doesNotMatch(withoutFlatpak.stdout, /isn't installed/);
  });
});

describe('when installing fails', () => {
  // An npm that writes what installing does, then fails.
  const bin = fs.mkdtempSync(path.join(root, 'bin-'));
  fs.writeFileSync(
    path.join(bin, 'npm'),
    '#!/bin/sh\nmkdir node_modules && touch package-lock.json\nexit 1\n',
    {mode: 0o755},
  );
  const create = (cwd: string, name: string) =>
    spawnSync('node', [CREATE, name], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {...process.env, PATH: `${bin}:${process.env.PATH}`},
    }).status;

  it('leaves nothing behind, so trying again works', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'failing-'));
    assert.equal(create(cwd, 'Notes'), 1);
    assert.deepEqual(fs.readdirSync(cwd), []);
  });

  it('leaves the current directory as it was, with .', () => {
    const cwd = fs.mkdtempSync(path.join(root, 'failing-here-'));
    fs.mkdirSync(path.join(cwd, '.git'));
    assert.equal(create(cwd, '.'), 1);
    assert.deepEqual(fs.readdirSync(cwd), ['.git']);
  });
});
