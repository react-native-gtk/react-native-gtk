// What `drive-gtk` does with a real app: the tests app's Accessibility screen
// (apps/tests/screens/Accessibility.tsx), from its bundle, in the
// repository's build, which it starts, reads, clicks, types into, records,
// profiles, and stops, in a runtime and a cache directory of its own.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, before, it} from 'node:test';

import {projectSession} from '../session.ts';

const REPOSITORY = path.resolve(import.meta.dirname, '../../../..');
const DRIVE_GTK = path.join(REPOSITORY, 'packages/automation/cli/bin/drive-gtk.ts');
const TESTS_APP = path.join(REPOSITORY, 'build/host/tests/bin/host-tests');
const TESTS_DIR = path.join(REPOSITORY, 'apps/tests');
const BUNDLE = path.join(TESTS_DIR, 'build/index.gtk.bundle');
// The Accessibility screen's Save button and text input, in the window, which
// has no title bar, as the tests app's app.json says.
const SAVE: [number, number] = [104, 40];
const NAME: [number, number] = [576, 80];
// The session the commands drive unless they name one: the repository's,
// where they run.
const PROJECT_SESSION = projectSession(REPOSITORY);

// The sessions' directory, under XDG_RUNTIME_DIR, and their recordings',
// under XDG_CACHE_HOME, so the tests run beside a session of the user's.
const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-drive-gtk-test-'));
const outputDir = path.join(runtimeDir, 'output');

// Runs a drive-gtk command, and returns its exit status and output.
function driveGtk(...args: string[]) {
  const result = spawnSync(process.execPath, [DRIVE_GTK, ...args], {
    cwd: REPOSITORY,
    encoding: 'utf8',
    env: {
      ...process.env,
      XDG_RUNTIME_DIR: runtimeDir,
      XDG_CACHE_HOME: path.join(runtimeDir, 'cache'),
    },
    timeout: 180_000,
  });
  return {status: result.status, stdout: result.stdout, stderr: result.stderr};
}

// How long an MP4 file's video is, in seconds, as its movie header says.
function mp4Duration(file: string): number {
  const mp4 = fs.readFileSync(file);
  assert.equal(mp4.subarray(4, 8).toString(), 'ftyp');
  const header = mp4.indexOf('mvhd');
  assert.equal(mp4[header + 4], 0, 'the movie header has 32-bit times');
  return mp4.readUInt32BE(header + 20) / mp4.readUInt32BE(header + 16);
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
  driveGtk('--session=second', 'stop');
  fs.rmSync(runtimeDir, {recursive: true, force: true});
});

it('says when no session runs', () => {
  assert.match(fails('click', '1', '2'), new RegExp(`no session "${PROJECT_SESSION}" runs`));
  assert.match(fails('--session=second', 'tree'), /--session=second start runs one/);
});

it('says what it cannot start', () => {
  assert.match(fails('start', '--', './no-such-app'), /the app could not start: .*No such file/);
  assert.match(
    fails('start', '--', 'sh', '-c', 'echo goodbye; exit 3'),
    /exit status: 3.*\n.*goodbye/,
  );
});

it('rejects input it cannot send', () => {
  succeeds('start', '--', TESTS_APP, `--bundle=${BUNDLE}`, '--app=Accessibility');
  assert.match(fails('click', '1'), /missing required argument 'y'/);
  assert.match(fails('key', 'Hyper+a'), /Hyper in "Hyper\+a" is no modifier/);
  assert.match(fails('key', 'NoSuchKey'), /NoSuchKey/);
  succeeds('stop');
});

it('drives an app', () => {
  succeeds('start', '--', TESTS_APP, `--bundle=${BUNDLE}`, '--app=Accessibility');
  assert.match(
    fails('start', '--', TESTS_APP),
    new RegExp(`this project's session, "${PROJECT_SESSION}", is running already`),
  );

  assert.match(succeeds('tree'), /label "Pressed 0 times"/);
  succeeds('click', ...SAVE.map(String));
  const tree = succeeds('tree');
  assert.match(tree, /label "Pressed 1 time"/);
  assert.match(tree, /polite "Pressed 1 time"/);
  const data = JSON.parse(succeeds('tree', '--json')) as {application: {ref: string}};
  assert.match(data.application.ref, /^e\d+$/);

  succeeds('click', ...NAME.map(String));
  succeeds('type', 'Ada (1815)!');
  succeeds('key', 'Control+a');
  assert.match(
    succeeds('tree'),
    /text box "Your name" [^\n]*text="Ada \(1815\)!" selected="Ada \(1815\)!"/,
  );

  // What the app copied, as another app pastes it, and what copy copied.
  assert.equal(succeeds('clipboard'), 'The clipboard holds nothing.\n');
  succeeds('key', 'Control+c');
  assert.equal(succeeds('clipboard'), 'Ada (1815)!');
  succeeds('copy', 'Hallo');
  assert.equal(succeeds('clipboard'), 'Hallo');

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
  assert.match(succeeds('windows'), /^w1 "Accessibility" 360x294 at \d+,\d+ active$/m);

  // What the app logged, then only what is new.
  assert.match(succeeds('logs'), /Running "Accessibility"/);
  assert.doesNotMatch(succeeds('logs'), /Running "Accessibility"/);

  // A second session, beside the first.
  succeeds(
    '--session=second',
    'start',
    '--',
    TESTS_APP,
    `--bundle=${BUNDLE}`,
    '--app=Accessibility',
  );
  assert.deepEqual(
    succeeds('sessions').trim().split('\n').sort(),
    [PROJECT_SESSION, 'second'].sort(),
  );
  assert.match(succeeds('--session=second', 'tree'), /label "Pressed 0 times"/);
  succeeds('--session=second', 'stop');

  succeeds('stop');
  assert.match(fails('tree'), new RegExp(`no session "${PROJECT_SESSION}" runs`));
});

it('records a video', () => {
  succeeds('start', '--scale=2', '--', TESTS_APP, `--bundle=${BUNDLE}`, '--app=Accessibility');
  assert.match(fails('stop-recording'), /no recording runs/);
  assert.match(fails('record', 'demo.gif'), /saved as an \.mp4 or a \.webm file/);

  const video = path.join(outputDir, 'demo.mp4');
  succeeds('record', video);
  assert.match(fails('record'), /a recording runs already/);
  // The wait before the click, which it leaves out but for a moment.
  spawnSync('sleep', ['3']);
  succeeds('click', ...SAVE.map(String));
  assert.equal(succeeds('stop-recording').trim(), video);
  const duration = mp4Duration(video);
  assert.ok(duration > 0.5 && duration < 2.5, `the video is ${duration} seconds long`);

  // One that runs when the session stops, which saves it.
  const webm = path.join(outputDir, 'demo.webm');
  succeeds('record', webm);
  assert.equal(succeeds('stop').trim(), webm);
  assert.equal(fs.readFileSync(webm).readUInt32BE(0), 0x1a45dfa3, 'a WebM file');
  assert.deepEqual(
    fs.readdirSync(path.join(runtimeDir, 'cache/rngtk-automation/sessions', PROJECT_SESSION)),
    [],
  );
});

it("prints the app's marks", () => {
  succeeds('start', '--', TESTS_APP, `--bundle=${BUNDLE}`, '--app=Accessibility');
  assert.match(fails('marks'), /started without --profile: .* start --profile/);
  succeeds('stop');

  succeeds('start', '--profile', '--', TESTS_APP, `--bundle=${BUNDLE}`, '--app=Accessibility');
  succeeds('click', ...NAME.map(String));
  succeeds('type', 'a');
  // Each from the app's start, in milliseconds, and for how long: the app
  // starting, its frames, and the key it handled, but none of GLib's.
  const marks = succeeds('marks');
  assert.match(marks, /^ +\d+\.\d{3} ms +\d+\.\d{3} ms {2}GTK Application startup$/m);
  assert.match(marks, /ms {2}GTK Frameclock cycle$/m);
  assert.match(marks, /ms {2}GTK Presented window$/m);
  assert.match(marks, /ms {2}GTK Event {2}key-press \{keyval=97,/m);
  assert.doesNotMatch(marks, /GLib/);
  // Then only what is new, with GLib's too.
  succeeds('type', 'b');
  const next = succeeds('marks', '--all');
  assert.doesNotMatch(next, /Application startup/);
  assert.match(next, /ms {2}GTK Event {2}key-press \{keyval=98,/m);
  assert.match(next, /ms {2}GLib GSource\.dispatch/m);
  // The latest alone, and how many it left out.
  succeeds('type', 'c');
  const limited = driveGtk('marks', '--limit=2');
  assert.equal(limited.status, 0, limited.stderr);
  assert.equal(limited.stdout.trimEnd().split('\n').length, 2);
  assert.match(limited.stderr, /\(\d+ earlier marks left out: --limit=\d+ prints them all\.\)/);
  succeeds('stop');
});
