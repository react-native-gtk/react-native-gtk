/**
 * Tests the whole path a new app takes, from the packages as they'd be
 * published: creates an app, which has no native project, runs its tests,
 * gives it a native package of its own that needs a Flatpak module, and what
 * software stores list it by, builds its Flatpak to share, which validates
 * what it installs for the desktop, then runs it
 * in the SDK with Metro until it starts, and drives it as an agent does
 * (drive-gtk), keeping its window in build/new-app.png, and typing its name. It
 * needs Flatpak and a display. The prebuilt host is used if it's filled (build-prebuilt.mts),
 * and compiled if not; the prebuilt driver, which runs in the SDK, is filled
 * if it isn't (packages/driver/scripts/build-prebuilt.mts).
 *
 * Usage: node test-new-app.mts
 */

import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {cacheDir} from '../cli/flatpak/sdk.js';

const PACKAGES = [
  'gtk',
  'adwaita',
  'adwaita-navigation',
  'driver',
  'driver-linux-x64',
  'icons',
  'jest-preset',
  'router',
  'host-linux-x64',
];

const repository = path.resolve(import.meta.dirname, '../../..');

// Runs a command, and returns what it printed.
function output(command: string, args: string[], cwd: string): string {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed.`);
  }
  return result.stdout;
}

function run(command: string, args: string[], cwd: string) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const {status} = spawnSync(command, args, {cwd, stdio: 'inherit'});
  if (status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed.`);
  }
}

// How long run-gtk may take to build the app and start it.
const RUN_TIMEOUT_MS = 30 * 60_000;

// Runs the app with run-gtk until it starts, as React Native logs, then
// stops it, as Ctrl-C does.
async function runUntilStarted(cwd: string) {
  const args = ['--no-install', 'react-native', 'run-gtk'];
  console.log(`\n$ npx ${args.join(' ')}`);
  const child = spawn('npx', args, {cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe']});
  const exited = new Promise(resolve => child.once('exit', resolve));
  let output = '';
  const started = await new Promise<boolean>(resolve => {
    const timer = setTimeout(() => resolve(false), RUN_TIMEOUT_MS);
    void exited.then(() => resolve(false));
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (data: string) => {
        process.stdout.write(data);
        output += data;
        if (output.includes('Running "')) {
          clearTimeout(timer);
          resolve(true);
        }
      });
    }
  });
  // Ctrl-C reaches the whole process group.
  try {
    process.kill(-(child.pid ?? 0), 'SIGINT');
  } catch {}
  await exited;
  if (!started) {
    throw new Error("The app didn't start with run-gtk.");
  }
}

// In the home directory, as Flatpak Builder can't see the system's /tmp.
const parent = path.join(os.homedir(), '.cache/react-native-gtk');
fs.mkdirSync(parent, {recursive: true});
const directory = fs.mkdtempSync(path.join(parent, 'new-app-'));
try {
  if (!fs.existsSync(path.join(repository, 'packages/driver-linux-x64/rngtk-driver'))) {
    run('node', [path.join(repository, 'packages/driver/scripts/build-prebuilt.mts')], repository);
  }
  const tarballs = path.join(directory, 'tarballs');
  for (const name of PACKAGES) {
    run('pnpm', ['pack', '--pack-destination', tarballs], path.join(repository, 'packages', name));
  }
  run(
    'node',
    [
      path.join(repository, 'packages/create-react-native-gtk/index.js'),
      'new-app',
      `--packages=${tarballs}`,
      '--yes',
    ],
    directory,
  );
  const app = path.join(directory, 'new-app');
  if (fs.existsSync(path.join(app, 'gtk'))) {
    throw new Error('The new app has a gtk/ native project, which the platform generates.');
  }

  // The docs its AGENTS.md points its agent to.
  const docs = 'node_modules/@react-native-gtk/gtk/docs/index.md';
  if (!fs.existsSync(path.join(app, docs))) {
    throw new Error(`The new app has no ${docs}.`);
  }
  if (!fs.readFileSync(path.join(app, 'AGENTS.md'), 'utf8').includes(path.dirname(docs))) {
    throw new Error("The new app's AGENTS.md does not point to its docs.");
  }
  if (!fs.readFileSync(path.join(app, 'CLAUDE.md'), 'utf8').includes('@AGENTS.md')) {
    throw new Error("The new app's CLAUDE.md does not import its AGENTS.md.");
  }

  // Its checks, as its AGENTS.md has its agent run them.
  run('npm', ['run', 'typecheck'], app);
  run('npm', ['test'], app);

  // A native package of the app's own, in its folder, which npm links into
  // node_modules: one with a library the runtime lacks, which the app can't
  // start without.
  fs.cpSync(
    path.join(repository, 'packages/gtk/test/flatpak-package'),
    path.join(app, 'packages/flatpak-package'),
    {recursive: true},
  );
  run('npm', ['install', './packages/flatpak-package'], app);

  // What software stores list it by, and its icon.
  const appJsonFile = path.join(app, 'app.json');
  const appJson = JSON.parse(fs.readFileSync(appJsonFile, 'utf8'));
  fs.cpSync(
    path.join(repository, 'apps/playground/assets/icon.svg'),
    path.join(app, 'assets/icon.svg'),
  );
  appJson.gtk = {
    ...appJson.gtk,
    icon: './assets/icon.svg',
    summary: 'Greet people',
    description: ['Greets whoever types their name, as a new app does.'],
  };
  fs.writeFileSync(appJsonFile, `${JSON.stringify(appJson, null, 2)}\n`);
  const packageJsonFile = path.join(app, 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonFile, 'utf8'));
  packageJson.homepage = 'https://example.org/new-app';
  fs.writeFileSync(packageJsonFile, `${JSON.stringify(packageJson, null, 2)}\n`);

  run('npx', ['--no-install', 'react-native', 'build-gtk'], app);
  if (!fs.existsSync(path.join(app, 'build/flatpak/new-app.flatpak'))) {
    throw new Error("build-gtk didn't write the app's bundle.");
  }
  // What the build installed for the desktop, which it validated.
  const id = appJson.gtk.applicationId;
  const files = path.join(cacheDir(`${id}-release`), 'app/files/share');
  for (const file of [
    `applications/${id}.desktop`,
    `dbus-1/services/${id}.service`,
    `metainfo/${id}.metainfo.xml`,
    `icons/hicolor/scalable/apps/${id}.svg`,
  ]) {
    if (!fs.existsSync(path.join(files, file))) {
      throw new Error(`The app's Flatpak has no ${file}.`);
    }
  }

  // An old version's section, with notes of the app's own, which running it
  // refreshes, and keeps.
  const agentsFile = path.join(app, 'AGENTS.md');
  const section = fs.readFileSync(agentsFile, 'utf8');
  fs.writeFileSync(
    agentsFile,
    '<!-- BEGIN:react-native-gtk -->\nOld advice.\n<!-- END:react-native-gtk -->\n\n# Our notes\n',
  );

  await runUntilStarted(app);
  if (fs.readFileSync(agentsFile, 'utf8') !== `${section}\n# Our notes\n`) {
    throw new Error("Running the app didn't refresh AGENTS.md's section, keeping the app's notes.");
  }

  // Driven: the name typed into its field greets.
  const driveGtk = (...args: string[]) =>
    output('npx', ['--no-install', 'react-native', 'drive-gtk', ...args], app);
  try {
    driveGtk('start');
    const window = path.join(repository, 'build/new-app.png');
    fs.mkdirSync(path.dirname(window), {recursive: true});
    driveGtk('screenshot', window);
    console.log(`\nIts window: ${window}`);
    const tree = driveGtk('tree');
    if (!tree.includes('text box "Your name"')) {
      throw new Error(`The driven app has no name field:\n${tree}`);
    }
    // The middle of the field, where the template's first screen shows it.
    driveGtk('click', '108', '170');
    driveGtk('type', 'Ada');
    if (!driveGtk('tree').includes('label "Hello, Ada!"')) {
      throw new Error("Typing into the driven app didn't greet.");
    }
    const driven = path.join(repository, 'build/new-app-driven.png');
    driveGtk('screenshot', driven);
    console.log(`\nIts window, driven: ${driven}`);
  } finally {
    spawnSync('npx', ['--no-install', 'react-native', 'drive-gtk', 'stop'], {
      cwd: app,
      stdio: 'inherit',
    });
  }
  console.log('\nThe new app builds, runs, and is driven.');
} finally {
  fs.rmSync(directory, {recursive: true, force: true});
}
