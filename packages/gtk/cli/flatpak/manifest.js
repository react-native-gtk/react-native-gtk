/**
 * An app's Flatpak manifest, from its app.json and its package-lock.json, with
 * every source listed, so it builds without network access, as Flathub builds.
 *
 * Its modules go from what changes least to what changes most, as
 * flatpak-builder rebuilds a module and all those after it: what native packages
 * need, React Native's JavaScript packages, the host, the app's other packages,
 * and the app.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {fail} = require('../fail');
const {
  CMAKE_ARGS,
  COMPILER_LIBRARY_PATH,
  COMPILER_PATH,
  RUNTIME_VERSION,
  SDK_EXTENSIONS,
  shellQuote,
} = require('./sdk');
const {PREBUILT_HOST_PACKAGE} = require('../prebuilt');

const ARCHIVES = path.join(__dirname, '../../host/cmake/third-party-archives.json');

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

// Where the build keeps the app's sources and packages, which it leaves out of
// the Flatpak.
const BUILD_ROOT = '/app/react-native-gtk-build';
// Where a build that compiles the host lays it out.
const BUILD_PREBUILT = `${BUILD_ROOT}/host`;
// React Native's packages, which the host's build needs.
const HOST_ROOTS = ['node_modules/react-native', 'node_modules/@react-native-gtk/gtk'];

// The names of the manifest's own modules, which a package's can't take.
const PACKAGES_MODULE = 'react-native-packages';
const HOST_MODULE = 'react-native-gtk-host';
const APP_PACKAGES_MODULE = 'app-packages';

const CONFIGURE = ['cmake', ...CMAKE_ARGS, '-DCMAKE_BUILD_TYPE=Release'].join(' ');

function readLockfile(root) {
  const file = path.join(root, 'package-lock.json');
  if (!fs.existsSync(file)) {
    fail(
      `A Flatpak builds offline from the sources package-lock.json lists, and ${root} ` +
        'has none. Run `npm install` to make it.',
    );
  }
  const {packages} = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (packages == null) {
    fail(`${file} is too old: run \`npm install\` to update it.`);
  }
  return packages;
}

// Whether a package installs here, as npm decides. Its tarballs for other
// systems, as esbuild's, aren't downloaded.
function installsHere(entry) {
  const matches = (list, value) =>
    list == null ||
    list.some(item => item === value || item === 'any') ||
    (list.every(item => item.startsWith('!')) && !list.includes(`!${value}`));
  return (
    matches(entry.os, process.platform) &&
    matches(entry.cpu, process.arch) &&
    (entry.libc == null || entry.libc.includes('glibc'))
  );
}

// The installed packages, by where they go in node_modules, all but those a
// tarball brings, and the app's own packages, which npm links from folders in
// the app (file: dependencies), by where it links them, with those folders.
function lockedPackages(root, packages) {
  const links = new Map();
  for (const [location, entry] of Object.entries(packages)) {
    if (!entry.link) {
      continue;
    }
    const target = path.normalize(entry.resolved ?? '');
    if (target === '.' || target.startsWith('..') || path.isAbsolute(target)) {
      fail(
        `${location} in ${root}/package-lock.json links ${entry.resolved}, which isn't in ` +
          "the app's folder, all a Flatpak builds from.",
      );
    }
    links.set(location, target);
  }
  const folders = new Set(links.values());
  const installed = new Map();
  for (const [location, entry] of Object.entries(packages)) {
    if (
      location === '' ||
      entry.link ||
      // A linked package's folder, which the app's sources bring.
      folders.has(location) ||
      entry.inBundle ||
      entry.extraneous ||
      !installsHere(entry)
    ) {
      continue;
    }
    if (entry.resolved == null) {
      fail(
        `${location} in ${root}/package-lock.json isn't installed from a tarball, ` +
          'which a Flatpak needs to list it.',
      );
    }
    installed.set(location, entry);
  }
  return {installed, links};
}

// Where Node finds the package `name` from the package at `from`.
function resolveFrom(installed, from, name) {
  let base = from;
  for (;;) {
    const candidate = `${base === '' ? '' : `${base}/`}node_modules/${name}`;
    if (installed.has(candidate)) {
      return candidate;
    }
    if (base === '') {
      return null;
    }
    const parent = base.lastIndexOf('/node_modules/');
    base = parent < 0 ? '' : base.slice(0, parent);
  }
}

// The packages `roots` need, with those they need in turn.
function withDependencies(installed, roots) {
  const found = new Set();
  const visit = location => {
    if (found.has(location)) {
      return;
    }
    found.add(location);
    const entry = installed.get(location);
    for (const dependencies of [
      entry.dependencies,
      entry.optionalDependencies,
      entry.peerDependencies,
    ]) {
      for (const name of Object.keys(dependencies ?? {})) {
        const dependency = resolveFrom(installed, location, name);
        if (dependency != null) {
          visit(dependency);
        }
      }
    }
  };
  roots.forEach(visit);
  return found;
}

// A tarball's source: what the lockfile says it is, downloaded or, as a package
// being tested before it's published, on this system.
function tarballSource(root, location, entry, destFilename) {
  const common = {type: 'file', dest: 'tarballs', 'dest-filename': destFilename};
  if (entry.resolved.startsWith('file:')) {
    return {
      ...common,
      path: path.resolve(root, entry.resolved.slice('file:'.length)),
    };
  }
  const sha512 = /^sha512-(.+)$/.exec(entry.integrity ?? '')?.[1];
  if (sha512 == null) {
    fail(
      `${location} in ${root}/package-lock.json has no sha512 integrity, which a ` +
        'Flatpak needs to verify it.',
    );
  }
  return {
    ...common,
    url: entry.resolved,
    sha512: Buffer.from(sha512, 'base64').toString('hex'),
  };
}

// What npm does with a tarball: unpack it where the lockfile says, and link its
// executables. Packages' install scripts don't run, as they can't download.
function installCommands(location, entry, tarball) {
  const target = `${BUILD_ROOT}/${location}`;
  const separator = location.lastIndexOf('node_modules/') + 'node_modules'.length;
  const binDir = `${BUILD_ROOT}/${location.slice(0, separator)}/.bin`;
  const packageDir = location.slice(separator + 1);
  return [
    `mkdir -p ${shellQuote(target)}`,
    `tar -xzf ${shellQuote(`tarballs/${tarball}`)} --strip-components=1 --no-same-owner -C ${shellQuote(target)}`,
    `chmod -R u+rwX,go+rX ${shellQuote(target)}`,
    ...Object.entries(entry.bin ?? {}).flatMap(([name, file]) => [
      `mkdir -p ${shellQuote(binDir)}`,
      `chmod +x ${shellQuote(`${target}/${file}`)}`,
      `ln -sf ${shellQuote(`../${packageDir}/${path.posix.normalize(file)}`)} ${shellQuote(`${binDir}/${name}`)}`,
    ]),
  ];
}

// A module unpacking these packages into node_modules.
function nodeModulesModule(root, name, installed, locations) {
  const sources = [];
  const commands = [];
  for (const location of [...locations].sort()) {
    const entry = installed.get(location);
    const tarball = `${location.replaceAll('/', '+')}.tgz`;
    sources.push(tarballSource(root, location, entry, tarball));
    commands.push(...installCommands(location, entry, tarball));
  }
  return {
    name,
    buildsystem: 'simple',
    sources: [...sources, {type: 'script', 'dest-filename': 'install-packages.sh', commands}],
    'build-commands': ['sh install-packages.sh'],
  };
}

// The host, compiled and laid out as its prebuilt package, for a build of the
// app against it, as against that package.
function hostModule() {
  const gtkPackage = `${BUILD_ROOT}/node_modules/@react-native-gtk/gtk`;
  const archives = JSON.parse(fs.readFileSync(ARCHIVES, 'utf8'));
  return {
    name: HOST_MODULE,
    buildsystem: 'simple',
    sources: Object.entries(archives).map(([name, {url, sha256}]) => ({
      type: 'file',
      url,
      sha256,
      dest: 'downloads',
      'dest-filename': `${name}.tar.gz`,
    })),
    'build-commands': [
      // With launchers, as flatpak-builder's compiler cache wraps only GCC's names.
      `${CONFIGURE} -DCMAKE_C_COMPILER_LAUNCHER=ccache -DCMAKE_CXX_COMPILER_LAUNCHER=ccache -S ${gtkPackage}/host -B build -DRNGTK_BUILD_PREBUILT=ON -DRNGTK_DOWNLOADS_DIR="$PWD/downloads"`,
      'cmake --build build --target rngtk',
      `node ${gtkPackage}/host/cmake/package-prebuilt.js build ${BUILD_PREBUILT}`,
    ],
  };
}

// The app, with its own packages linked into node_modules, as npm links them.
// Their packages come from the lockfile, as the app's do.
function appModule(name, prebuiltDir, links) {
  const linked = [...links].sort();
  return {
    name,
    buildsystem: 'simple',
    sources: [
      {
        type: 'dir',
        // The manifest is in build/flatpak.
        path: '../..',
        skip: [
          'node_modules',
          'build',
          '.git',
          ...linked.map(([, folder]) => `${folder}/node_modules`),
        ],
      },
    ],
    'build-commands': [
      `cp -a . ${BUILD_ROOT}/`,
      ...linked.flatMap(([location, folder]) => [
        `mkdir -p ${shellQuote(path.posix.dirname(`${BUILD_ROOT}/${location}`))}`,
        `ln -sfn ${shellQuote(path.posix.relative(path.posix.dirname(location), folder))} ${shellQuote(`${BUILD_ROOT}/${location}`)}`,
      ]),
      `${CONFIGURE} -S ${BUILD_ROOT}/node_modules/@react-native-gtk/gtk/host/app -B ${BUILD_ROOT}/build/gtk -DRNGTK_APP_DIR=${BUILD_ROOT} -DCMAKE_INSTALL_PREFIX=/app -DCMAKE_INSTALL_LIBDIR=lib -DRNGTK_PREBUILT_DIR=${prebuiltDir}`,
      `cmake --build ${BUILD_ROOT}/build/gtk`,
      `cmake --install ${BUILD_ROOT}/build/gtk`,
      // What the desktop knows the app by, as installed: its metainfo, its
      // launcher and its icon, which must agree, as Flathub checks them.
      'appstreamcli validate-tree --no-net /app',
    ],
  };
}

/**
 * @param {string} root The app's directory.
 * @param {{name: string, applicationId: string, flatpak?: {finishArgs?: string[]}}} project
 * @param {Record<string, any>} dependencies The app's, as the CLI configures them.
 */
function flatpakManifest(root, project, dependencies = {}) {
  const {installed, links} = lockedPackages(root, readLockfile(root));
  const prebuiltLocation = `node_modules/${PREBUILT_HOST_PACKAGE}`;
  const usesPrebuilt = installed.has(prebuiltLocation);
  const roots = [...HOST_ROOTS, ...(usesPrebuilt ? [prebuiltLocation] : [])];
  for (const location of roots) {
    if (!installed.has(location)) {
      fail(`${root}/package-lock.json doesn't list ${location}.`);
    }
  }
  const hostPackages = withDependencies(installed, roots);
  const otherPackages = [...installed.keys()].filter(location => !hostPackages.has(location));
  return {
    ...manifestBase(project.applicationId),
    command: project.name,
    'finish-args': finishArgs(project, dependencies),
    cleanup: [BUILD_ROOT.slice('/app'.length)],
    modules: [
      ...packageModules(dependencies, reservedModules(project)),
      nodeModulesModule(root, PACKAGES_MODULE, installed, hostPackages),
      ...(usesPrebuilt ? [] : [hostModule()]),
      nodeModulesModule(root, APP_PACKAGES_MODULE, installed, otherPackages),
      appModule(
        project.name,
        usesPrebuilt ? `${BUILD_ROOT}/${prebuiltLocation}` : BUILD_PREBUILT,
        links,
      ),
    ],
  };
}

const reservedModules = project => [
  PACKAGES_MODULE,
  HOST_MODULE,
  APP_PACKAGES_MODULE,
  project.name,
];

// A manifest for `id` whose last module, `name`, builds nothing: building up to
// it, with --stop-at, leaves a directory that runs commands in the SDK, with
// `modules` built into it.
const sdkDirManifest = (id, name, modules = []) => ({
  ...manifestBase(id),
  modules: [...modules, {name, buildsystem: 'simple', 'build-commands': []}],
});

/**
 * What a development build needs built for it, which builds the app itself:
 * what its native packages need, if anything, up to the app's module, which
 * flatpak-builder stops at.
 *
 * @param {{name: string}} project
 * @param {string} id The development build's application ID.
 * @param {Record<string, any>} dependencies
 */
function developmentManifest(project, id, dependencies) {
  return sdkDirManifest(id, project.name, packageModules(dependencies, reservedModules(project)));
}

module.exports = {
  developmentManifest,
  finishArgs,
  flatpakManifest,
  sdkDirManifest,
};
