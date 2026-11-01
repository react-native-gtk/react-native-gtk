/**
 * Checks that this system can build and run the app without Flatpak (`run-gtk
 * --native`), and says what to do about what it can't.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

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

// What compiling the host needs, which GTK's own development files don't bring.
function checkHostLibraries() {
  return [
    {module: 'icu-uc', name: 'ICU', version: '0', dnf: 'libicu-devel'},
    {module: 'readline', name: 'readline', version: '0', dnf: 'readline-devel'},
  ].map(checkLibrary);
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
    ...checkHostLibraries(),
    checkImageLoaders(),
    checkDisplay(),
  ];
}

module.exports = {checks};
