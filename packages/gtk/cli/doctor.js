/**
 * `react-native doctor-gtk`: checks that this system can build and run the app,
 * and says what to do about what it can't. `--json` is for tools and agents.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {missingForPrebuiltHost, prebuiltHostDir} = require('./prebuilt');

const REQUIRED_LIBRARIES = [
  {module: 'gtk4', name: 'GTK', version: '4.24', dnf: 'gtk4-devel'},
  {module: 'libsoup-3.0', name: 'libsoup', version: '3.0', dnf: 'libsoup3-devel'},
  {module: 'glycin-2', name: 'glycin', version: '2.0', dnf: 'glycin-devel'},
  {
    module: 'glycin-gtk4-2',
    name: "glycin's GTK support",
    version: '2.0',
    dnf: 'glycin-gtk4-devel',
  },
];
const ADWAITA = {
  module: 'libadwaita-1',
  name: 'libadwaita',
  version: '1.10',
  dnf: 'libadwaita-devel',
};
const REQUIRED_CMAKE = [3, 25];

// What a command prints, or null if it can't run or fails.
function output(command, args = []) {
  try {
    return childProcess.execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10_000,
    });
  } catch {
    return null;
  }
}

const hasCommand = command => output('which', [command]) != null;

// How to install a package here, as far as we know this system's names.
function install(dnfPackage, generally) {
  return hasCommand('dnf')
    ? `sudo dnf install ${dnfPackage}`
    : `Install ${generally}, with your system's package manager.`;
}

function checkNode(root) {
  const required = reactNativePackage(root)?.engines?.node;
  const major = Number(process.versions.node.split('.')[0]);
  const wanted = Number(required?.match(/\d+/)?.[0] ?? 0);
  return {
    name: 'Node.js',
    ok: major >= wanted,
    detail: process.versions.node,
    fix: `React Native needs Node.js ${required}.`,
  };
}

function reactNativePackage(root) {
  try {
    return JSON.parse(
      fs.readFileSync(
        require.resolve('react-native/package.json', {paths: [root]}),
        'utf8',
      ),
    );
  } catch {
    return null;
  }
}

function checkTool(command, name, dnfPackage) {
  const version = output(command, ['--version'])
    ?.split('\n')[0]
    ?.match(/\d+(\.\d+)+/)?.[0];
  return {
    name,
    ok: version != null,
    detail: version ?? 'not found',
    fix: install(dnfPackage, name),
  };
}

function checkCmake() {
  const check = checkTool('cmake', 'CMake', 'cmake');
  if (check.ok) {
    const [major, minor] = check.detail.split('.').map(Number);
    if (
      major < REQUIRED_CMAKE[0] ||
      (major === REQUIRED_CMAKE[0] && minor < REQUIRED_CMAKE[1])
    ) {
      check.ok = false;
      check.fix = `The build needs CMake ${REQUIRED_CMAKE.join('.')} or newer.`;
    }
  }
  return check;
}

function checkLibrary({module, name, version, dnf}) {
  const found = output('pkg-config', ['--modversion', module])?.trim();
  const ok =
    found != null &&
    output('pkg-config', [`--atleast-version=${version}`, module]) != null;
  return {
    name,
    ok,
    detail: found ?? 'not found',
    fix: install(dnf, `${name} ${version} or newer, with its development files`),
  };
}

// Whether this system's loader can run the prebuilt host: built elsewhere, it
// needs system libraries at least as new as those it was built with.
function checkPrebuiltHost(root) {
  const name = 'Prebuilt host';
  const fromSource =
    'The first build will compile the host from source, which takes several minutes.';
  const dir = prebuiltHostDir(root);
  if (dir == null) {
    return {
      name,
      ok: true,
      warning: true,
      detail: `none for ${process.platform} ${process.arch}`,
      fix: fromSource,
    };
  }
  const built = fs
    .readFileSync(path.join(dir, 'react-native-version.txt'), 'utf8')
    .trim();
  const installed = reactNativePackage(root)?.version;
  if (built !== installed) {
    return {
      name,
      ok: false,
      detail: `for React Native ${built}, and the app has ${installed}`,
      fix: `Install react-native@${built}.`,
    };
  }
  const missing = missingForPrebuiltHost(dir);
  return {
    name,
    ok: true,
    warning: missing.length > 0,
    detail:
      missing.length > 0
        ? `can't run on this system: ${missing[0]}`
        : `React Native ${built}`,
    fix: `${fromSource} That also needs libatomic, ICU's and readline's development files, and Python.`,
  };
}

function checkDisplay() {
  const display = process.env.WAYLAND_DISPLAY ?? process.env.DISPLAY;
  return {
    name: 'Display',
    ok: true,
    warning: display == null,
    detail: display ?? 'none',
    fix: "Apps can be built here, but can't open a window.",
  };
}

function checkImageLoaders() {
  return {
    name: 'Image decoding',
    ok: true,
    warning: !hasCommand('bwrap'),
    detail: hasCommand('bwrap') ? 'sandboxed' : "bubblewrap isn't installed",
    fix: `Images need it to load outside Flatpak. ${install('bubblewrap glycin-loaders', 'bubblewrap and glycin\'s loaders')}`,
  };
}

function checks(root) {
  const usesAdwaita = fs.existsSync(
    path.join(root, 'node_modules/@react-native-gtk/adwaita'),
  );
  return [
    checkNode(root),
    checkTool('clang++', 'Clang', 'clang'),
    checkCmake(),
    checkTool('ninja', 'Ninja', 'ninja-build'),
    checkTool('pkg-config', 'pkg-config', 'pkgconf'),
    ...REQUIRED_LIBRARIES.map(checkLibrary),
    ...(usesAdwaita ? [checkLibrary(ADWAITA)] : []),
    checkPrebuiltHost(root),
    checkImageLoaders(),
    checkDisplay(),
  ];
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{json?: boolean}} args
 */
function doctor(_argv, ctx, args) {
  const results = checks(ctx.root);
  const ok = results.every(result => result.ok);
  if (args.json) {
    console.log(JSON.stringify({ok, checks: results}, null, 2));
  } else {
    for (const {name, ok: passed, warning, detail, fix} of results) {
      const mark = !passed ? '✗' : warning ? '!' : '✓';
      console.log(`${mark} ${name}: ${detail}`);
      if (!passed || warning) {
        console.log(`    ${fix}`);
      }
    }
    console.log(
      ok ? '\nThis system can build the app.' : "\nThis system can't build the app yet.",
    );
  }
  process.exitCode = ok ? 0 : 1;
}

module.exports = {
  checks,
  command: {
    name: 'doctor-gtk',
    description: 'Checks that this system can build and run the app.',
    func: doctor,
    options: [{name: '--json', description: 'Prints the results as JSON'}],
  },
};
