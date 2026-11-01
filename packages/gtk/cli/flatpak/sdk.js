/**
 * What building in Flatpak's GNOME SDK takes, which developing an app, shipping
 * it and making the prebuilt host all do.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {fail} = require('../fail');

const FLATHUB = 'https://dl.flathub.org/repo/flathub.flatpakrepo';

// The GNOME release with the GTK and libadwaita the host requires, and the
// extensions of the Freedesktop SDK it is built on.
const RUNTIME_VERSION = '51';
const FREEDESKTOP_VERSION = '26.08';
const LLVM = 'llvm22';
const NODE = 'node24';
const SDK_EXTENSIONS = [LLVM, NODE].map(
  name => `org.freedesktop.Sdk.Extension.${name}`,
);
const COMPILER_PATH = `/usr/lib/sdk/${LLVM}/bin:/usr/lib/sdk/${NODE}/bin`;
const COMPILER_LIBRARY_PATH = `/usr/lib/sdk/${LLVM}/lib`;
const BUILDER = 'org.flatpak.Builder';

// What any GTK app needs to show a window.
const BASE_FINISH_ARGS = [
  '--share=ipc',
  '--socket=wayland',
  '--socket=fallback-x11',
  '--device=dri',
];

// What the app's native packages ask of its Flatpak, in a stable order.
const packageRequests = dependencies =>
  Object.keys(dependencies)
    .sort()
    .flatMap(name => {
      const flatpak = dependencies[name].platforms?.gtk?.flatpak;
      return flatpak != null ? [{name, flatpak}] : [];
    });

// The app's permissions: those, what else it uses, in app.json's
// `gtk.flatpak.finishArgs`, and what its native packages use.
const finishArgs = (project, dependencies) => [
  ...new Set([
    ...BASE_FINISH_ARGS,
    ...(project.flatpak?.finishArgs ?? []),
    ...packageRequests(dependencies).flatMap(({flatpak}) => flatpak.finishArgs),
  ]),
];

// The modules the app's native packages need, once each, as packages may share
// one. `reserved` are the names of the manifest's own.
function packageModules(dependencies, reserved) {
  const modules = new Map();
  for (const {name, flatpak} of packageRequests(dependencies)) {
    for (const module of flatpak.modules) {
      if (reserved.includes(module.name)) {
        fail(`${name} has the Flatpak module ${module.name}, a name the app's build uses.`);
      }
      const other = modules.get(module.name);
      if (other != null && JSON.stringify(other.module) !== JSON.stringify(module)) {
        fail(`${other.name} and ${name} define the Flatpak module ${module.name} differently.`);
      }
      modules.set(module.name, other ?? {name, module});
    }
  }
  return [...modules.values()].map(({module}) => module);
}

// What a manifest for `id` says of how to build: the same for all, as a change
// rebuilds every module.
const manifestBase = id => ({
  id,
  runtime: 'org.gnome.Platform',
  'runtime-version': RUNTIME_VERSION,
  sdk: 'org.gnome.Sdk',
  'sdk-extensions': SDK_EXTENSIONS,
  'build-options': {
    'append-path': COMPILER_PATH,
    'prepend-ld-library-path': COMPILER_LIBRARY_PATH,
    // The SDK's hardening marks what libc returns as not to ignore, as old
    // third-party code does, which React Native builds with -Werror.
    cxxflags: '-Wno-error=unused-result',
  },
});

// The CMake arguments of a build in the SDK.
const CMAKE_ARGS = [
  '-G',
  'Ninja',
  '-DCMAKE_C_COMPILER=clang',
  '-DCMAKE_CXX_COMPILER=clang++',
];

const SDK_REFS = [
  `org.gnome.Sdk//${RUNTIME_VERSION}`,
  `org.gnome.Platform//${RUNTIME_VERSION}`,
  ...SDK_EXTENSIONS.map(extension => `${extension}//${FREEDESKTOP_VERSION}`),
];

const shellQuote = text => `'${text.replaceAll("'", `'\\''`)}'`;

const isOnPath = command =>
  childProcess.spawnSync('which', [command], {stdio: 'ignore'}).status === 0;

// How to run Flatpak here: inside a container, such as a Toolbx one, it's the
// system's, which flatpak-spawn reaches.
function flatpakCommand() {
  if (isOnPath('flatpak')) {
    return ['flatpak'];
  }
  if (isOnPath('flatpak-spawn')) {
    return ['flatpak-spawn', '--host', 'flatpak'];
  }
  return fail(
    'The app builds and runs in Flatpak, which is not installed: see ' +
      'https://flatpak.org/setup/ for your system.',
  );
}

// Runs Flatpak, in the foreground: whether it succeeded.
function runFlatpak(flatpak, args, cwd) {
  return (
    childProcess.spawnSync(flatpak[0], [...flatpak.slice(1), ...args], {
      cwd,
      stdio: 'inherit',
    }).status === 0
  );
}

// Installs what isn't, from Flathub, as a first run needs: whether it's all
// there.
function installRefs(flatpak, refs) {
  const missing = refs.filter(
    ref =>
      childProcess.spawnSync(flatpak[0], [...flatpak.slice(1), 'info', ref], {
        stdio: 'ignore',
      }).status !== 0,
  );
  if (missing.length === 0) {
    return true;
  }
  console.log(
    `\nInstalling what the build needs, once, which can take a while: ${missing.join(', ')}.`,
  );
  return (
    runFlatpak(flatpak, [
      'remote-add',
      '--user',
      '--if-not-exists',
      'flathub',
      FLATHUB,
    ]) &&
    runFlatpak(flatpak, [
      'install',
      '--user',
      '--noninteractive',
      'flathub',
      ...missing,
    ])
  );
}

// Where Flatpak's working files for `name` go: outside the app, as React
// Native's CLI searches all of its directories each time it runs, and can't
// read all that a build makes. By runtime, as a directory stays on the runtime
// it was made for.
function cacheDir(name) {
  return path.join(
    process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), '.cache'),
    'react-native-gtk/flatpak',
    RUNTIME_VERSION,
    name,
  );
}

// `flatpak build`'s directory `name`, for the app `id`, made if it isn't there,
// which runs commands in the SDK.
function initBuildDir(flatpak, name, id) {
  const dir = cacheDir(name);
  if (
    childProcess.spawnSync(flatpak[0], [
      ...flatpak.slice(1),
      'build',
      dir,
      'true',
    ], {stdio: 'ignore'}).status === 0
  ) {
    return dir;
  }
  fs.mkdirSync(path.dirname(dir), {recursive: true});
  const made = runFlatpak(flatpak, [
    'build-init',
    ...SDK_EXTENSIONS.map(extension => `--sdk-extension=${extension}`),
    dir,
    id,
    'org.gnome.Sdk',
    'org.gnome.Platform',
    RUNTIME_VERSION,
  ]);
  return made ? dir : null;
}

// The `flatpak build` arguments of a command in the SDK, in `directory`, which
// it can write to, with `options` of `flatpak build`'s own.
function sdkArgs(buildDir, directory, options = []) {
  return [
    'build',
    `--filesystem=${directory}`,
    `--build-dir=${directory}`,
    `--env=PATH=/app/bin:/usr/bin:${COMPILER_PATH}`,
    `--env=LD_LIBRARY_PATH=/app/lib:${COMPILER_LIBRARY_PATH}`,
    ...options,
    buildDir,
  ];
}

module.exports = {
  BUILDER,
  CMAKE_ARGS,
  COMPILER_LIBRARY_PATH,
  COMPILER_PATH,
  FLATHUB,
  RUNTIME_VERSION,
  SDK_EXTENSIONS,
  SDK_REFS,
  cacheDir,
  finishArgs,
  flatpakCommand,
  initBuildDir,
  installRefs,
  manifestBase,
  packageModules,
  runFlatpak,
  sdkArgs,
  shellQuote,
};
