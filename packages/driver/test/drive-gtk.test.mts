// What `drive-gtk` does with a real app: the tests app's Accessibility screen
// (apps/tests/screens/Accessibility.tsx), from its bundle, in the
// repository's build, which it starts, reads, clicks, types into, and stops,
// in a session directory of its own.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, before, it} from 'node:test';

const REPOSITORY = path.resolve(import.meta.dirname, '../../..');
const DRIVE_GTK = path.join(REPOSITORY, 'packages/driver/src/bin/drive-gtk.ts');
const TESTS_APP = path.join(REPOSITORY, 'build/host/tests/bin/host-tests');
const TESTS_DIR = path.join(REPOSITORY, 'apps/tests');
const BUNDLE = path.join(TESTS_DIR, 'build/index.gtk.bundle');
// The Accessibility screen's Save button and text input, in the window,
// below its title bar, 39 high.
const SAVE: [number, number] = [104, 79];
const NAME: [number, number] = [576, 119];

// The session's directory, under XDG_RUNTIME_DIR, so the tests run beside a
// session of the user's.
const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-drive-gtk-test-'));
const outputDir = path.join(runtimeDir, 'output');

// Runs a drive-gtk command, and returns its exit status and output.
function driveGtk(...args: string[]) {
  const result = spawnSync(process.execPath, [DRIVE_GTK, ...args], {
    cwd: REPOSITORY,
    encoding: 'utf8',
    env: {...process.env, XDG_RUNTIME_DIR: runtimeDir},
    timeout: 180_000,
  });
  return {status: result.status, stdout: result.stdout, stderr: result.stderr};
}

// Runs a command that must succeed, and returns what it printed.
function succeeds(...args: string[]): string {
  const {status, stdout, stderr} = driveGtk(...args);
  assert.equal(status, 0, `drive-gtk ${args.join(' ')} failed:\n${stderr}`);
  return stdout;
}

// Runs a command that must fail, and returns its error.
function fails(...args: string[]): string {
  const {status, stderr} = driveGtk(...args);
  assert.equal(status, 1, `drive-gtk ${args.join(' ')} did not fail`);
  return stderr;
}

before(() => {
  assert.ok(fs.existsSync(TESTS_APP), `${TESTS_APP} does not exist: run pnpm build:host`);
  const bundle = spawnSync('pnpm', ['-s', 'bundle:gtk'], {cwd: TESTS_DIR, stdio: 'ignore'});
  assert.equal(bundle.status, 0, "the tests app's bundle did not build");
  fs.mkdirSync(outputDir);
});

after(() => {
  driveGtk('stop');
  fs.rmSync(runtimeDir, {recursive: true, force: true});
});

it('says when no session runs', () => {
  assert.match(fails('click', '1', '2'), /no session runs/);
});

it('says what it cannot start', () => {
  assert.match(fails('start', '--', './no-such-app'), /the app did not run: .*ENOENT/);
  assert.match(fails('start', '--', 'sh', '-c', 'echo goodbye; exit 3'), /status 3.*\n.*goodbye/);
});

it('rejects input it cannot send', () => {
  assert.match(fails('click', '1'), /missing required argument 'y'/);
  assert.match(fails('key', 'Hyper+a'), /there is no key "Hyper"/);
  assert.match(fails('type', 'é'), /cannot type "é"/);
});

it('drives an app', () => {
  succeeds('start', '--', TESTS_APP, `--bundle=${BUNDLE}`, 'Accessibility');
  assert.match(fails('start', '--', TESTS_APP), /a session is running already/);

  assert.match(succeeds('tree'), /label "Pressed 0 times"/);
  succeeds('click', ...SAVE.map(String));
  const tree = succeeds('tree');
  assert.match(tree, /label "Pressed 1 time"/);
  assert.match(tree, /polite "Pressed 1 time"/);

  succeeds('click', ...NAME.map(String));
  succeeds('type', 'Ada (1815)!');
  succeeds('key', 'Control+a');
  assert.match(
    succeeds('tree'),
    /text box "Your name" [^\n]*text="Ada \(1815\)!" selected="Ada \(1815\)!"/,
  );

  // What the window shows, a PNG at the size the app opens its window at,
  // then smaller, which the Save button stays in, then down to its minimum.
  const screenshotSize = () => {
    const screenshot = path.join(outputDir, 'window.png');
    assert.equal(succeeds('screenshot', screenshot).trim(), screenshot);
    const png = fs.readFileSync(screenshot);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  assert.deepEqual(screenshotSize(), [640, 480]);
  succeeds('resize', '420', '300');
  assert.deepEqual(screenshotSize(), [420, 300]);
  succeeds('click', ...SAVE.map(String));
  assert.match(succeeds('tree'), /label "Pressed 2 times"/);
  succeeds('resize', '100', '100');
  assert.deepEqual(screenshotSize(), [360, 294]);

  // What the app logged, without the host's lines for the driver, then only
  // what is new.
  const logs = succeeds('logs');
  assert.match(logs, /Running "Accessibility"/);
  assert.doesNotMatch(logs, /RNGTK_SCREENSHOT/);
  assert.doesNotMatch(succeeds('logs'), /Running "Accessibility"/);

  succeeds('stop');
  assert.match(fails('tree'), /no session runs/);
});
