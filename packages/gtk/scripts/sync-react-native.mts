/**
 * Builds the JavaScript side of the platform package.
 *
 * Apps never import this package by name. When bundling for `--platform gtk`,
 * the React Native CLI rewrites every `react-native` import to this package
 * (see react-native.config.js), so it has to contain a full copy of
 * react-native's JavaScript. This script makes that copy from the installed
 * `react-native` package and then adds the `.gtk.js` variants:
 *
 * - every file under src-gtk/, written by hand and overlaid as-is;
 * - every entry of `copies` in overrides.json: an upstream `.android.js` or
 *   `.ios.js` file reused unchanged as the `.gtk.js` variant;
 * - every entry of `patches` in overrides.json: an upstream file with exact
 *   text replacements, for small changes to modules with no platform
 *   variants. Each replacement must match the given number of times
 *   (`count`, 1 by default), so upstream changes to patched lines fail the
 *   sync instead of going unnoticed.
 *
 * `derived` in overrides.json records the upstream file each hand-written
 * file started from, with its hash. When an upgrade changes that upstream
 * file, this script lists it for review.
 *
 * It copies react-native's TypeScript types too (`types_generated`, which
 * react-native generates from its Flow sources), which `patches` change as
 * they change the JavaScript, the file patched in place: they type what gtk
 * adds, such as `gtk` among `Platform`'s platforms. Apps' TypeScript takes
 * them for `react-native`'s through `typescript-config.json`.
 *
 * Usage: node scripts/sync-react-native.mts [--update-hashes]
 *
 * --update-hashes: after reviewing the files listed as changed upstream,
 *   record the installed react-native version and hashes in overrides.json.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';

type Manifest = {
  baseVersion: string;
  copies?: Record<string, string>;
  patches?: Array<{
    file: string;
    baseFile: string;
    replacements: Array<{find: string; replace: string; count?: number}>;
  }>;
  derived?: Array<{file: string; baseFile: string; baseHash: string}>;
};

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..');
const OVERRIDES_DIR = path.join(PACKAGE_ROOT, 'src-gtk');
const MANIFEST_PATH = path.join(PACKAGE_ROOT, 'overrides.json');

// Entries of the react-native package mirrored into this package.
const MIRRORED_ENTRIES = ['index.js', 'index.js.flow', 'Libraries', 'src', 'types_generated'];
const MIRRORED_DIRS = ['Libraries', 'src'];

function main() {
  const updateHashes = process.argv.includes('--update-hashes');
  const manifest: Manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const {copies = {}, patches = [], derived = []} = manifest;
  const reactNativeRoot = path.dirname(
    createRequire(import.meta.url).resolve('react-native/package.json', {
      paths: [PACKAGE_ROOT],
    }),
  );
  const reactNativePackage = JSON.parse(
    fs.readFileSync(path.join(reactNativeRoot, 'package.json'), 'utf8'),
  );
  const {version} = reactNativePackage;

  if (minorVersion(version) !== minorVersion(manifest.baseVersion)) {
    fail(
      `react-native ${version} is installed, but overrides.json targets ` +
        `${manifest.baseVersion}. Review the overrides for the new version, ` +
        'then run this script with --update-hashes.',
    );
  }

  for (const entry of MIRRORED_ENTRIES) {
    const target = path.join(PACKAGE_ROOT, entry);
    fs.rmSync(target, {recursive: true, force: true});
    fs.cpSync(path.join(reactNativeRoot, entry), target, {recursive: true});
  }
  if (fs.existsSync(OVERRIDES_DIR)) {
    fs.cpSync(OVERRIDES_DIR, PACKAGE_ROOT, {recursive: true});
  }

  for (const [file, baseFile] of Object.entries(copies)) {
    const base = path.join(reactNativeRoot, baseFile);
    if (!fs.existsSync(base)) {
      fail(`${file} is copied from ${baseFile}, which no longer exists.`);
    }
    if (fs.existsSync(path.join(OVERRIDES_DIR, file))) {
      fail(`${file} is listed in "copies" but also exists in src-gtk/.`);
    }
    fs.copyFileSync(base, path.join(PACKAGE_ROOT, file));
  }

  for (const patch of patches) {
    const base = path.join(reactNativeRoot, patch.baseFile);
    if (!fs.existsSync(base)) {
      fail(`${patch.file} patches ${patch.baseFile}, which no longer exists.`);
    }
    if (fs.existsSync(path.join(OVERRIDES_DIR, patch.file))) {
      fail(`${patch.file} is listed in "patches" but also exists in src-gtk/.`);
    }
    let content = fs.readFileSync(base, 'utf8');
    for (const {find, replace, count = 1} of patch.replacements) {
      const found = content.split(find).length - 1;
      if (found !== count) {
        fail(
          `${patch.file}: expected ${count} of ${JSON.stringify(find)} in ` +
            `${patch.baseFile}, found ${found}. Update the patch in ` +
            'overrides.json.',
        );
      }
      content = content.split(find).join(replace);
    }
    fs.writeFileSync(path.join(PACKAGE_ROOT, patch.file), content);
  }

  const changedUpstream: NonNullable<Manifest['derived']> = [];
  for (const entry of derived) {
    const base = path.join(reactNativeRoot, entry.baseFile);
    const hash = fs.existsSync(base) ? sha256(base) : null;
    if (hash === entry.baseHash) {
      continue;
    }
    if (updateHashes && hash != null) {
      entry.baseHash = hash;
    } else {
      changedUpstream.push(entry);
    }
  }
  if (updateHashes) {
    manifest.baseVersion = version;
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  }

  const ownExports = Object.keys(
    JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')).exports,
  );
  const missingExports = Object.keys(reactNativePackage.exports).filter(
    key => !key.startsWith('./scripts/') && !ownExports.includes(key),
  );

  const missingVariants = MIRRORED_DIRS.flatMap(dir =>
    findModulesWithoutGtkVariant(path.join(PACKAGE_ROOT, dir)),
  );

  for (const entry of changedUpstream) {
    console.warn(
      `warning: ${entry.baseFile} changed upstream; review src-gtk/${entry.file}, ` +
        'then run with --update-hashes.',
    );
  }
  for (const key of missingExports) {
    console.warn(`warning: react-native exports "${key}", but this package does not.`);
  }
  if (missingVariants.length > 0) {
    fail(
      'These modules only have iOS and Android variants, so they would not ' +
        'resolve for gtk. Add each one to "copies" in overrides.json or to ' +
        `src-gtk/:\n${missingVariants.map(file => `  ${file}`).join('\n')}`,
    );
  }

  console.log(
    `Synced react-native ${version}: ${Object.keys(copies).length} ` +
      `copied and ${patches.length} patched files, and ${derived.length} ` +
      'hand-written gtk variants.',
  );
}

/**
 * Finds modules with `.ios.js` or `.android.js` variants that `gtk` cannot
 * resolve. A plain `.js` file does not count when it only re-exports the
 * platform variant (react-native keeps those for deep imports): Metro would
 * resolve its import back to itself. A `require()` of the platform variant
 * is fine, because react-native only does that behind a `Platform.OS` check.
 */
function findModulesWithoutGtkVariant(dir: string): string[] {
  const missing: string[] = [];
  for (const entry of fs.readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    const match = /^(.+)\.(android|ios)\.js$/.exec(entry.name);
    if (!entry.isFile() || match == null) {
      continue;
    }
    const name = match[1];
    const base = path.join(entry.parentPath, name);
    const relative = path.relative(PACKAGE_ROOT, base);
    if (
      missing.includes(relative) ||
      fs.existsSync(`${base}.gtk.js`) ||
      fs.existsSync(`${base}.native.js`)
    ) {
      continue;
    }
    const fallback = `${base}.js`;
    const reexportsItself = new RegExp(`\\bfrom\\s*['"]\\./${escapeRegExp(name)}['"]`);
    if (!fs.existsSync(fallback) || reexportsItself.test(fs.readFileSync(fallback, 'utf8'))) {
      missing.push(relative);
    }
  }
  return missing;
}

function minorVersion(version: string): string {
  return version.split('.').slice(0, 2).join('.');
}

function sha256(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

main();
