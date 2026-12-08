/**
 * Keeps the platform package in step with the installed react-native.
 *
 * The package's JavaScript is react-native's, which Metro and Jest resolve
 * from the react-native the app has, with the platform's own modules in place
 * of those at the same paths (resolver.js): the files in overrides/, written
 * for gtk, and in patched/, which this script writes, each react-native's file
 * with exact text replacements, from `patches` in overrides.json, for small
 * changes to modules all platforms share. Each replacement must match the
 * given number of times (`count`, 1 by default), so upstream changes to
 * patched lines fail instead of going unnoticed.
 *
 * It checks the platform's modules against the installed react-native:
 *
 * - each `.gtk.js` file in overrides/ is listed in `overrides` in
 *   overrides.json, with the upstream file it was written from and that
 *   file's SHA-256, and when an upgrade changes that file, it is listed for
 *   review;
 * - a plain `.js` file in overrides/, a module of gtk's own, must not be one
 *   react-native has;
 * - every module of react-native's with only iOS and Android variants has a
 *   `.gtk.js` module of the platform's, or it would not resolve on gtk.
 *
 * It then writes types/, react-native's TypeScript types (`types_generated`,
 * which react-native generates from its Flow sources, and the globals they
 * reference), with `typePatches` from overrides.json, replacements as
 * `patches` are, which type what gtk adds, such as `gtk` among `Platform`'s
 * platforms. Apps' TypeScript takes them for `react-native`'s through
 * `typescript-config.json`.
 *
 * Usage: node scripts/sync-react-native.mts [--update-hashes]
 *
 * --update-hashes: after reviewing the overrides listed as changed upstream,
 *   or a new version of react-native, record the installed react-native
 *   version and hashes in overrides.json.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';

type Replacements = Array<{find: string; replace: string; count?: number}>;

type Manifest = {
  baseVersion: string;
  overrides: Array<{file: string; baseFile: string; baseHash: string}>;
  patches: Array<{file: string; baseFile: string; replacements: Replacements}>;
  typePatches: Array<{file: string; replacements: Replacements}>;
};

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..');
const OVERRIDES_DIR = path.join(PACKAGE_ROOT, 'overrides');
const PATCHED_DIR = path.join(PACKAGE_ROOT, 'patched');
const MANIFEST_PATH = path.join(PACKAGE_ROOT, 'overrides.json');
const TYPES = 'types_generated';
// Where the types are written: react-native's, laid out as in react-native, as
// its index.d.ts references the globals in src/types.
const TYPES_DIR = path.join(PACKAGE_ROOT, 'types');
const TYPE_ENTRIES = [TYPES, 'src/types'];

function main() {
  const updateHashes = process.argv.includes('--update-hashes');
  const manifest: Manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const reactNativeRoot = path.dirname(
    createRequire(import.meta.url).resolve('react-native/package.json', {
      paths: [PACKAGE_ROOT],
    }),
  );
  const {version} = JSON.parse(fs.readFileSync(path.join(reactNativeRoot, 'package.json'), 'utf8'));

  const files = fs
    .readdirSync(OVERRIDES_DIR, {recursive: true, withFileTypes: true})
    .filter(entry => entry.isFile())
    .map(entry => path.relative(OVERRIDES_DIR, path.join(entry.parentPath, entry.name)));
  const listed = new Set(manifest.overrides.map(entry => entry.file));
  const unlisted = files.filter(file => file.endsWith('.gtk.js') && !listed.has(file));
  if (unlisted.length > 0) {
    fail(
      'These overrides are not listed in overrides.json, with the upstream ' +
        `file each was written from:\n${unlisted.map(file => `  ${file}`).join('\n')}`,
    );
  }
  for (const file of files.filter(file => !file.endsWith('.gtk.js'))) {
    if (fs.existsSync(path.join(reactNativeRoot, file))) {
      fail(`overrides/${file} replaces react-native's: name it .gtk.js and list it.`);
    }
  }

  const changedUpstream: Manifest['overrides'] = [];
  for (const entry of manifest.overrides) {
    if (!fs.existsSync(path.join(OVERRIDES_DIR, entry.file))) {
      fail(`overrides.json lists ${entry.file}, which is not in overrides/.`);
    }
    const base = path.join(reactNativeRoot, entry.baseFile);
    if (!fs.existsSync(base)) {
      fail(`overrides/${entry.file} is written from ${entry.baseFile}, which no longer exists.`);
    }
    const hash = sha256(base);
    if (hash === entry.baseHash) {
      continue;
    }
    if (updateHashes) {
      entry.baseHash = hash;
    } else {
      changedUpstream.push(entry);
    }
  }
  if (updateHashes) {
    manifest.baseVersion = version;
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  }

  writePatched(reactNativeRoot, manifest.patches);

  const missingVariants = ['Libraries', 'src'].flatMap(dir =>
    findModulesWithoutGtkVariant(reactNativeRoot, dir),
  );
  if (missingVariants.length > 0) {
    fail(
      'These modules only have iOS and Android variants, so they would not ' +
        'resolve on gtk. Add a .gtk.js variant of each to overrides/, or a patch of ' +
        'one of its variants to overrides.json:\n' +
        missingVariants.map(file => `  ${file}`).join('\n'),
    );
  }

  writeTypes(reactNativeRoot, manifest.typePatches);

  if (version !== manifest.baseVersion && !updateHashes) {
    console.warn(
      `warning: react-native ${version} is installed, but overrides.json targets ` +
        `${manifest.baseVersion}; review the overrides for it, then run with --update-hashes.`,
    );
  }
  for (const entry of changedUpstream) {
    console.warn(
      `warning: ${entry.baseFile} changed upstream; review overrides/${entry.file}, ` +
        'then run with --update-hashes.',
    );
  }
  console.log(
    `Synced react-native ${version}: ${manifest.overrides.length} overrides, ` +
      `${manifest.patches.length} patched files and ${manifest.typePatches.length} ` +
      'patched type files.',
  );
}

function writeTypes(reactNativeRoot: string, patches: Manifest['typePatches']) {
  fs.rmSync(TYPES_DIR, {recursive: true, force: true});
  for (const entry of TYPE_ENTRIES) {
    fs.cpSync(path.join(reactNativeRoot, entry), path.join(TYPES_DIR, entry), {recursive: true});
  }
  const target = path.join(TYPES_DIR, TYPES);
  for (const patch of patches) {
    const file = path.join(target, patch.file);
    if (!fs.existsSync(file)) {
      fail(`overrides.json patches ${TYPES}/${patch.file}, which no longer exists.`);
    }
    fs.writeFileSync(
      file,
      applyReplacements(
        fs.readFileSync(file, 'utf8'),
        patch.replacements,
        `${TYPES}/${patch.file}`,
      ),
    );
  }
}

function writePatched(reactNativeRoot: string, patches: Manifest['patches']) {
  fs.rmSync(PATCHED_DIR, {recursive: true, force: true});
  for (const patch of patches) {
    const base = path.join(reactNativeRoot, patch.baseFile);
    if (!fs.existsSync(base)) {
      fail(`${patch.file} patches ${patch.baseFile}, which no longer exists.`);
    }
    if (fs.existsSync(path.join(OVERRIDES_DIR, patch.file))) {
      fail(`${patch.file} is patched in overrides.json but also in overrides/.`);
    }
    const file = path.join(PATCHED_DIR, patch.file);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(
      file,
      applyReplacements(fs.readFileSync(base, 'utf8'), patch.replacements, patch.file),
    );
  }
}

function applyReplacements(content: string, replacements: Replacements, file: string): string {
  for (const {find, replace, count = 1} of replacements) {
    const found = content.split(find).length - 1;
    if (found !== count) {
      fail(
        `${file}: expected ${count} of ${JSON.stringify(find)}, found ${found}. ` +
          'Update the patch in overrides.json.',
      );
    }
    content = content.split(find).join(replace);
  }
  return content;
}

/**
 * Finds react-native's modules with `.ios.js` or `.android.js` variants that
 * gtk cannot resolve. A plain `.js` file does not count when it only
 * re-exports the platform variant (react-native keeps those for deep
 * imports): Metro would resolve its import back to itself. A `require()` of
 * the platform variant is fine, because react-native only does that behind a
 * `Platform.OS` check.
 */
function findModulesWithoutGtkVariant(reactNativeRoot: string, dir: string): string[] {
  const missing = new Set<string>();
  for (const entry of fs.readdirSync(path.join(reactNativeRoot, dir), {
    recursive: true,
    withFileTypes: true,
  })) {
    const match = /^(.+)\.(android|ios)\.js$/.exec(entry.name);
    if (!entry.isFile() || match == null) {
      continue;
    }
    const name = match[1];
    const base = path.join(entry.parentPath, name);
    const relative = path.relative(reactNativeRoot, base);
    if (
      [OVERRIDES_DIR, PATCHED_DIR].some(dir =>
        fs.existsSync(path.join(dir, `${relative}.gtk.js`)),
      ) ||
      fs.existsSync(`${base}.native.js`)
    ) {
      continue;
    }
    const fallback = `${base}.js`;
    const reexportsItself = new RegExp(`\\bfrom\\s*['"]\\./${escapeRegExp(name)}['"]`);
    if (!fs.existsSync(fallback) || reexportsItself.test(fs.readFileSync(fallback, 'utf8'))) {
      missing.add(relative);
    }
  }
  return [...missing];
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
