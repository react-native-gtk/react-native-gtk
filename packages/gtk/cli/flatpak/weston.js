/**
 * The Weston a development build is driven on (`drive-gtk`), with the driver's
 * Weston module and accessibility reader: built once, in the GNOME SDK, into a cache of its own, which
 * every app's development builds share, and never into an app, as only
 * development builds can be driven. A headless Weston, with the desktop shell
 * alone, where the app's window has its own size, and what it needs that the
 * SDK lacks.
 */

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const {fail} = require('../fail');
const {runBuilder} = require('./build');
const {COMPILER_PATH, RUNTIME_VERSION, SDK_EXTENSIONS, cacheDir, flatpakCommand} = require('./sdk');

// What flatpak-builder knows the build by, and locks it with.
const WESTON_ID = 'io.github.react_native_gtk.Weston';

// The sources of the driver's module, in its package's weston-input/, and of
// its accessibility reader, in accessibility-reader/.
const MODULE_SOURCES = ['input.c', 'capture.c', 'capture.h', 'cursor.c', 'cursor.h'];
const READER_SOURCES = ['reader.c'];
// The protocols the module offers, and refers to, from wayland-protocols.
const PROTOCOLS = '$(pkg-config --variable=pkgdatadir wayland-protocols)';
/**
 * The manifest that builds Weston and the driver's module and accessibility
 * reader, from their sources in `moduleDir` and `readerDir`.
 *
 * @param {string} moduleDir
 * @param {string} readerDir
 */
function westonManifest(moduleDir, readerDir) {
  const meson = (name, url, tag, configOpts = []) => ({
    name,
    buildsystem: 'meson',
    'config-opts': configOpts,
    sources: [{type: 'git', url, tag}],
  });
  return {
    id: WESTON_ID,
    runtime: 'org.gnome.Platform',
    'runtime-version': RUNTIME_VERSION,
    sdk: 'org.gnome.Sdk',
    'sdk-extensions': SDK_EXTENSIONS,
    command: 'weston',
    modules: [
      {
        name: 'mtdev',
        'config-opts': ['--disable-static'],
        sources: [
          {
            type: 'archive',
            url: 'https://bitmath.se/org/code/mtdev/mtdev-1.1.7.tar.bz2',
            sha256: 'a107adad2101fecac54ac7f9f0e0a0dd155d954193da55c2340c97f2ff1d814e',
          },
        ],
      },
      // Which libweston links, though a headless Weston reads no devices.
      meson('libinput', 'https://gitlab.freedesktop.org/libinput/libinput.git', '1.31.3', [
        '-Dlibwacom=false',
        '-Ddebug-gui=false',
        '-Dtests=false',
        '-Ddocumentation=false',
        '-Dlua-plugins=disabled',
      ]),
      // Weston takes versions from 0.2 to before 0.4.
      meson(
        'libdisplay-info',
        'https://gitlab.freedesktop.org/emersion/libdisplay-info.git',
        '0.3.0',
      ),
      meson('weston', 'https://gitlab.freedesktop.org/wayland/weston.git', '15.0.1', [
        '-Dbackend-drm=false',
        '-Dbackend-headless=true',
        '-Dbackend-pipewire=false',
        '-Dbackend-rdp=false',
        '-Dbackend-vnc=false',
        '-Dbackend-wayland=false',
        '-Dbackend-x11=false',
        '-Dbackend-default=headless',
        '-Drenderer-gl=false',
        '-Drenderer-vulkan=false',
        '-Dxwayland=false',
        '-Dsystemd=false',
        '-Dremoting=false',
        '-Dpipewire=false',
        '-Dshell-desktop=true',
        '-Dshell-kiosk=false',
        '-Dshell-ivi=false',
        '-Dshell-lua=false',
        '-Ddeprecated-shell-fullscreen=false',
        '-Dcolor-management-lcms=false',
        '-Dimage-jpeg=false',
        '-Dimage-webp=false',
        '-Dtools=[]',
        '-Ddemo-clients=false',
        '-Dsimple-clients=[]',
        '-Dresize-pool=false',
        '-Dwcap-decode=false',
        '-Dtests=false',
        '-Ddoc=false',
        '-Dperfetto=false',
      ]),
      {
        name: 'rngtk-weston-input',
        buildsystem: 'simple',
        'build-options': {'append-path': COMPILER_PATH},
        'build-commands': [
          `wayland-scanner server-header ${PROTOCOLS}/staging/cursor-shape/cursor-shape-v1.xml cursor-shape-v1-server-protocol.h`,
          `wayland-scanner private-code ${PROTOCOLS}/staging/cursor-shape/cursor-shape-v1.xml cursor-shape-v1-protocol.c`,
          `wayland-scanner private-code ${PROTOCOLS}/stable/tablet/tablet-v2.xml tablet-v2-protocol.c`,
          'clang -shared -fPIC -Wall -Werror -I. -o rngtk-weston-input.so input.c capture.c cursor.c cursor-shape-v1-protocol.c tablet-v2-protocol.c $(pkg-config --cflags --libs libweston-15 weston pixman-1 libpng)',
          'install -Dm644 rngtk-weston-input.so ${FLATPAK_DEST}/lib/rngtk-weston-input.so',
        ],
        sources: MODULE_SOURCES.map(source => ({type: 'file', path: path.join(moduleDir, source)})),
      },
      {
        name: 'rngtk-accessibility-reader',
        buildsystem: 'simple',
        'build-options': {'append-path': COMPILER_PATH},
        'build-commands': [
          'clang -Wall -Werror -o rngtk-accessibility-reader reader.c $(pkg-config --cflags --libs gio-unix-2.0)',
          'install -Dm755 rngtk-accessibility-reader ${FLATPAK_DEST}/bin/rngtk-accessibility-reader',
        ],
        sources: READER_SOURCES.map(source => ({type: 'file', path: path.join(readerDir, source)})),
      },
    ],
  };
}

/**
 * Builds Weston and the driver's module and accessibility reader, from the
 * driver's package in `driverDir`, into their cache, unless they are there
 * already, from this manifest and these sources. Returns the Weston to run in
 * the SDK, the module and the reader.
 *
 * @param {string} cwd
 * @param {string} driverDir
 * @returns {Promise<{dir: string, weston: {executable: string, env: Record<string, string>}, inputModule: string, accessibilityReader: string}>}
 */
async function westonForDriver(cwd, driverDir) {
  const moduleDir = path.join(driverDir, 'weston-input');
  const readerDir = path.join(driverDir, 'accessibility-reader');
  const manifest = westonManifest(moduleDir, readerDir);
  const dir = cacheDir('weston');
  // flatpak-builder's directory, with what it built in files/, as /app.
  const buildDir = path.join(dir, 'build');
  const files = path.join(buildDir, 'files');
  const executable = path.join(files, 'bin/weston');
  const builtPath = path.join(dir, 'built.json');
  // What was built: the manifest, and the sources, which it copies.
  const moduleHash = crypto.createHash('sha256');
  for (const source of [
    ...MODULE_SOURCES.map(source => path.join(moduleDir, source)),
    ...READER_SOURCES.map(source => path.join(readerDir, source)),
  ]) {
    moduleHash.update(fs.readFileSync(source));
  }
  const built = JSON.stringify({manifest, module: moduleHash.digest('hex')});
  if (
    !fs.existsSync(executable) ||
    !fs.existsSync(builtPath) ||
    fs.readFileSync(builtPath, 'utf8') !== built
  ) {
    console.log('Building Weston for the driver, once, which can take a few minutes.');
    fs.mkdirSync(dir, {recursive: true});
    // A build that stops leaves the directory incomplete.
    fs.rmSync(builtPath, {force: true});
    const manifestPath = path.join(dir, `${WESTON_ID}.json`);
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const succeeded = await runBuilder(
      flatpakCommand(),
      {applicationId: WESTON_ID},
      [
        '--force-clean',
        '--ccache',
        `--state-dir=${path.join(dir, 'state')}`,
        buildDir,
        manifestPath,
      ],
      cwd,
    );
    if (!succeeded) {
      fail('Building Weston failed: see above.');
    }
    fs.writeFileSync(builtPath, built);
  }
  // As built, for /app, which in a development build is the app's: its
  // libraries, and its backend, its shell and the shell's client, are found
  // where the cache is.
  const lib = path.join(files, 'lib');
  return {
    dir,
    weston: {
      executable,
      env: {
        LD_LIBRARY_PATH: `${lib}:${path.join(lib, 'weston')}`,
        WESTON_MODULE_MAP: [
          `headless-backend.so=${path.join(lib, 'libweston-15/headless-backend.so')}`,
          `desktop-shell.so=${path.join(lib, 'weston/desktop-shell.so')}`,
          `weston-desktop-shell=${path.join(files, 'libexec/weston-desktop-shell')}`,
        ].join(';'),
      },
    },
    inputModule: path.join(lib, 'rngtk-weston-input.so'),
    accessibilityReader: path.join(files, 'bin/rngtk-accessibility-reader'),
  };
}

module.exports = {westonForDriver};
