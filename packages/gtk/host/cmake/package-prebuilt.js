/**
 * Adds one build of the host to a prebuilt package, as PrebuiltHost.cmake uses
 * it. The build has RNGTK_BUILD_PREBUILT on, and its `rngtk` target built.
 *
 * Usage: node package-prebuilt.js <build directory> <package directory>
 *
 * A debug and a release build go side by side, in debug/ and release/, as their
 * C++ differs. Third-party headers are shared, with only the Boost headers the
 * build used. React Native's and the host's own come from their packages.
 *
 * It ships with the host, as a Flatpak's build runs it to compile the host.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const [buildDir, packageDir] = process.argv.slice(2).map(arg => path.resolve(arg));

const values = new Map();
for (const line of fs
  .readFileSync(path.join(buildDir, 'rngtk-prebuilt.txt'), 'utf8')
  .split('\n')) {
  const space = line.indexOf(' ');
  if (space > 0) {
    const key = line.slice(0, space);
    values.set(key, [...(values.get(key) ?? []), line.slice(space + 1)]);
  }
}
const single = key => values.get(key)[0];
const reactNative = single('reactNative');
const hostSource = single('hostSource');
const binaryDir = single('binaryDir');
const variant = single('config') === 'Debug' ? 'debug' : 'release';
const headers = /\.(h|hh|hpp|ipp|inc|tcc)$/;

function copyHeaders(from, to) {
  for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copyHeaders(source, target);
    } else if (headers.test(entry.name)) {
      fs.mkdirSync(to, {recursive: true});
      fs.copyFileSync(source, target);
    }
  }
}

// The headers under `include`'s directory that compiling the host read.
function usedHeaders(include) {
  const output = childProcess.execFileSync(
    'ninja',
    ['-C', buildDir, '-t', 'deps'],
    {maxBuffer: 1 << 30, encoding: 'utf8'},
  );
  const used = new Set();
  for (const line of output.split('\n')) {
    const file = path.resolve(buildDir, line.trim());
    if (file.startsWith(`${include}/`)) {
      used.add(file);
    }
  }
  return used;
}

// Where an include directory is once packaged, as PrebuiltHost.cmake reads it,
// or null for a system directory, which pkg-config gives.
function packagedInclude(include) {
  const directory = path.normalize(include);
  if (directory.startsWith(`${reactNative}/`)) {
    return `\${REACT_NATIVE_DIR}/${path.relative(reactNative, directory)}`;
  }
  if (directory.startsWith(`${hostSource}/`)) {
    return `\${RNGTK_HOST_DIR}/${path.relative(hostSource, directory)}`;
  }
  if (!directory.startsWith(`${binaryDir}/`)) {
    return null;
  }
  const relative = path.relative(binaryDir, directory);
  const target = path.join(packageDir, 'include', relative);
  if (relative.includes('boost')) {
    for (const file of usedHeaders(directory)) {
      const destination = path.join(target, path.relative(directory, file));
      fs.mkdirSync(path.dirname(destination), {recursive: true});
      fs.copyFileSync(file, destination);
    }
  } else {
    copyHeaders(directory, target);
  }
  return `\${RNGTK_PREBUILT_DIR}/include/${relative}`;
}

const variantDir = path.join(packageDir, variant);
fs.rmSync(variantDir, {recursive: true, force: true});
fs.mkdirSync(path.join(variantDir, 'lib'), {recursive: true});
fs.mkdirSync(path.join(variantDir, 'bin'), {recursive: true});

const strip = file =>
  childProcess.execFileSync('strip', ['--strip-debug', file]);
for (const key of ['library', 'jsi', 'hermes']) {
  const library = single(key);
  const target = path.join(variantDir, 'lib', path.basename(library));
  fs.copyFileSync(library, target);
  strip(target);
}
const hermesc = path.join(variantDir, 'bin/hermesc');
fs.copyFileSync(single('hermesc'), hermesc);
strip(hermesc);

const lines = [];
for (const include of values.get('include') ?? []) {
  const packaged = packagedInclude(include);
  if (packaged != null) {
    lines.push(`include ${packaged}`);
  }
}
for (const key of ['definition', 'option']) {
  for (const value of values.get(key) ?? []) {
    lines.push(`${key} ${value}`);
  }
}
fs.writeFileSync(path.join(variantDir, 'usage.txt'), `${lines.join('\n')}\n`);
const reactNativeVersion = JSON.parse(
  fs.readFileSync(path.join(reactNative, 'package.json'), 'utf8'),
).version;
fs.writeFileSync(
  path.join(packageDir, 'react-native-version.txt'),
  `${reactNativeVersion}\n`,
);
