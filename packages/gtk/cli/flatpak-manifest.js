/**
 * An app's Flatpak manifest, from its app.json and its package-lock.json, with
 * every source listed, so it builds without network access, as Flathub builds.
 *
 * Its modules go from what changes least to what changes most, as
 * flatpak-builder rebuilds a module and all those after it: React Native's
 * JavaScript packages, the host, the app's other packages, and the app.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ARCHIVES = path.join(__dirname, '../host/cmake/third-party-archives.json');

// The GNOME release with the GTK and libadwaita the host requires, and the
// extensions of the Freedesktop SDK it is built on.
const RUNTIME_VERSION = '51';
const SDK_EXTENSIONS = {
  llvm: 'org.freedesktop.Sdk.Extension.llvm22',
  node: 'org.freedesktop.Sdk.Extension.node24',
};
const FREEDESKTOP_VERSION = '26.08';

// What any GTK app needs to show a window. An app adds what else it uses in
// app.json's `gtk.flatpak.finishArgs`.
const BASE_FINISH_ARGS = [
  '--share=ipc',
  '--socket=wayland',
  '--socket=fallback-x11',
  '--device=dri',
];

// Where the build keeps the app's sources and packages, which it leaves out of
// the Flatpak.
const BUILD_ROOT = '/app/react-native-gtk-build';
const HOST_PACKAGE = `@react-native-gtk/host-${process.platform}-${process.arch}`;
// React Native's packages, which the host's build needs.
const HOST_ROOTS = ['node_modules/react-native', 'node_modules/@react-native-gtk/gtk'];

const CONFIGURE = [
  'cmake',
  '-G Ninja',
  '-DCMAKE_BUILD_TYPE=Release',
  '-DCMAKE_C_COMPILER=clang',
  '-DCMAKE_CXX_COMPILER=clang++',
  // flatpak-builder's compiler cache wraps only GCC's names.
  '-DCMAKE_C_COMPILER_LAUNCHER=ccache',
  '-DCMAKE_CXX_COMPILER_LAUNCHER=ccache',
].join(' ');

const shellQuote = text => `'${text.replaceAll("'", `'\\''`)}'`;

// The refs the build needs, which the system may have to install.
function buildRefs() {
  return [
    `org.gnome.Sdk//${RUNTIME_VERSION}`,
    `org.gnome.Platform//${RUNTIME_VERSION}`,
    ...Object.values(SDK_EXTENSIONS).map(
      extension => `${extension}//${FREEDESKTOP_VERSION}`,
    ),
  ];
}

function readLockfile(root) {
  const file = path.join(root, 'package-lock.json');
  if (!fs.existsSync(file)) {
    throw new Error(
      `A Flatpak builds offline from the sources package-lock.json lists, and ${root} ` +
        'has none. Run `npm install` to make it.',
    );
  }
  const {packages} = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (packages == null) {
    throw new Error(`${file} is too old: run \`npm install\` to update it.`);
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

// The installed packages, by where they go in node_modules: all but those a
// tarball brings, and the prebuilt host, which the build makes itself.
function installedPackages(root, packages) {
  const installed = new Map();
  for (const [location, entry] of Object.entries(packages)) {
    if (
      location === '' ||
      entry.inBundle ||
      entry.extraneous ||
      location.endsWith(`node_modules/${HOST_PACKAGE}`) ||
      !installsHere(entry)
    ) {
      continue;
    }
    if (entry.link || entry.resolved == null) {
      throw new Error(
        `${location} in ${root}/package-lock.json isn't installed from a tarball, ` +
          'which a Flatpak needs to list it.',
      );
    }
    installed.set(location, entry);
  }
  return installed;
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
    throw new Error(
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
    sources: [
      ...sources,
      {type: 'script', 'dest-filename': 'install-packages.sh', commands},
    ],
    'build-commands': ['sh install-packages.sh'],
  };
}

// The host, compiled and laid out as its prebuilt package is, where autolinking
// looks for that package, so the app builds against it as any app does.
function hostModule() {
  const gtkPackage = `${BUILD_ROOT}/node_modules/@react-native-gtk/gtk`;
  const prebuilt = `${BUILD_ROOT}/node_modules/${HOST_PACKAGE}`;
  const archives = JSON.parse(fs.readFileSync(ARCHIVES, 'utf8'));
  return {
    name: 'react-native-gtk-host',
    buildsystem: 'simple',
    sources: Object.entries(archives).map(([name, {url, sha256}]) => ({
      type: 'file',
      url,
      sha256,
      dest: 'downloads',
      'dest-filename': `${name}.tar.gz`,
    })),
    'build-commands': [
      `${CONFIGURE} -S ${gtkPackage}/host -B build -DRNGTK_BUILD_PREBUILT=ON -DRNGTK_DOWNLOADS_DIR="$PWD/downloads"`,
      'cmake --build build --target rngtk',
      `mkdir -p ${prebuilt}`,
      `echo '${JSON.stringify({name: HOST_PACKAGE, version: '0.0.0'})}' > ${prebuilt}/package.json`,
      `node ${gtkPackage}/cli/package-prebuilt.js build ${prebuilt}`,
    ],
  };
}

function appModule(name) {
  return {
    name,
    buildsystem: 'simple',
    sources: [
      {
        type: 'dir',
        // The manifest is in build/flatpak.
        path: '../..',
        skip: ['node_modules', 'build', '.git'],
      },
    ],
    'build-commands': [
      `cp -a . ${BUILD_ROOT}/`,
      `${CONFIGURE} -S ${BUILD_ROOT}/gtk -B ${BUILD_ROOT}/build/gtk -DCMAKE_INSTALL_PREFIX=/app -DCMAKE_INSTALL_LIBDIR=lib`,
      `cmake --build ${BUILD_ROOT}/build/gtk`,
      `cmake --install ${BUILD_ROOT}/build/gtk`,
    ],
  };
}

/**
 * @param {string} root The app's directory.
 * @param {{name: string, applicationId: string, flatpak?: {finishArgs?: string[]}}} project
 */
function flatpakManifest(root, project) {
  const installed = installedPackages(root, readLockfile(root));
  const hostPackages = withDependencies(
    installed,
    HOST_ROOTS.filter(location => {
      if (!installed.has(location)) {
        throw new Error(`${root}/package-lock.json doesn't list ${location}.`);
      }
      return true;
    }),
  );
  const otherPackages = [...installed.keys()].filter(
    location => !hostPackages.has(location),
  );
  const llvm = '/usr/lib/sdk/llvm22';
  return {
    id: project.applicationId,
    runtime: 'org.gnome.Platform',
    'runtime-version': RUNTIME_VERSION,
    sdk: 'org.gnome.Sdk',
    'sdk-extensions': Object.values(SDK_EXTENSIONS),
    command: project.name,
    'finish-args': [
      ...new Set([...BASE_FINISH_ARGS, ...(project.flatpak?.finishArgs ?? [])]),
    ],
    'build-options': {
      'append-path': `${llvm}/bin:/usr/lib/sdk/node24/bin`,
      'prepend-ld-library-path': `${llvm}/lib`,
      // The SDK's hardening marks what libc returns as not to ignore, as old
      // third-party code does, which React Native builds with -Werror.
      cxxflags: '-Wno-error=unused-result',
    },
    cleanup: [BUILD_ROOT.slice('/app'.length)],
    modules: [
      nodeModulesModule(root, 'react-native-packages', installed, hostPackages),
      hostModule(),
      nodeModulesModule(root, 'app-packages', installed, otherPackages),
      appModule(project.name),
    ],
  };
}

module.exports = {buildRefs, flatpakManifest};
