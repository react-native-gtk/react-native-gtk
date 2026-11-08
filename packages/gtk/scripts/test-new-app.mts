/**
 * Tests the whole path a new app takes, from the packages as they'd be
 * published: creates an app with a native package of its own that needs a
 * Flatpak module, builds its Flatpak to share, then runs it in the SDK with
 * Metro and has it save its window, which it keeps in build/new-app.png, and
 * drives it as an agent does (drive-gtk), typing its name. It needs Flatpak
 * and a display. The prebuilt host is used if it's filled
 * (build-prebuilt.mts), and compiled if not.
 *
 * Usage: node test-new-app.mts
 */

import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PACKAGES = [
  'gtk',
  'adwaita',
  'adwaita-navigation',
  'driver',
  'icons',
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

function run(command: string, args: string[], cwd: string, env: object = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const {status} = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: {...process.env, ...env},
  });
  if (status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed.`);
  }
}

// In the home directory, as Flatpak Builder can't see the system's /tmp.
const parent = path.join(os.homedir(), '.cache/react-native-gtk');
fs.mkdirSync(parent, {recursive: true});
const directory = fs.mkdtempSync(path.join(parent, 'new-app-'));
try {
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

  // A native package of the app's own, in its folder, which npm links into
  // node_modules: one with a library the runtime lacks, which the app can't
  // start without.
  fs.cpSync(
    path.join(repository, 'packages/gtk/test/flatpak-package'),
    path.join(app, 'packages/flatpak-package'),
    {recursive: true},
  );
  run('npm', ['install', './packages/flatpak-package'], app);

  run('npx', ['--no-install', 'react-native', 'build-gtk'], app);
  if (!fs.existsSync(path.join(app, 'build/flatpak/new-app.flatpak'))) {
    throw new Error("build-gtk didn't write the app's bundle.");
  }

  // An old version's section, with notes of the app's own, which running it
  // refreshes, and keeps.
  const agentsFile = path.join(app, 'AGENTS.md');
  const section = fs.readFileSync(agentsFile, 'utf8');
  fs.writeFileSync(
    agentsFile,
    '<!-- BEGIN:react-native-gtk -->\nOld advice.\n<!-- END:react-native-gtk -->\n\n# Our notes\n',
  );

  const screenshot = path.join(app, 'window.png');
  run('npx', ['--no-install', 'react-native', 'run-gtk'], app, {
    RNGTK_SCREENSHOT: screenshot,
    RNGTK_SCREENSHOT_DELAY: '3000',
  });
  if (!fs.existsSync(screenshot) || fs.statSync(screenshot).size === 0) {
    throw new Error("The app didn't save its window.");
  }
  if (fs.readFileSync(agentsFile, 'utf8') !== `${section}\n# Our notes\n`) {
    throw new Error("Running the app didn't refresh AGENTS.md's section, keeping the app's notes.");
  }
  const kept = path.join(repository, 'build/new-app.png');
  fs.mkdirSync(path.dirname(kept), {recursive: true});
  fs.copyFileSync(screenshot, kept);
  console.log(`\nIts window: ${kept}`);

  // Driven: the name typed into its field greets.
  const driveGtk = (...args: string[]) =>
    output('npx', ['--no-install', 'react-native', 'drive-gtk', ...args], app);
  try {
    driveGtk('start');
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
