// How the files of the app's routes directory become routes: the router's,
// as Metro's require.context lists them, and the route types', which the CLI
// generates from the directory itself. Plain CommonJS, as Node can't strip a
// package's types.

'use strict';

const isGroup = segment => /^\(.+\)$/.test(segment);
const catchAllParam = segment => segment.match(/^\[\.\.\.(.+)\]$/)?.[1] ?? null;
const dynamicParam = segment =>
  catchAllParam(segment) == null ? (segment.match(/^\[(.+)\]$/)?.[1] ?? null) : null;

const NOT_FOUND = '+not-found';

const isNotFound = name => name.split('/').at(-1) === NOT_FOUND;

// What require.context takes, and the CLI with it.
const SOURCE = /\.[jt]sx?$/;

const PLATFORM_SUFFIX = /\.(gtk|ios|android|web|native)$/;

// A shared group, `(a,b)`, is each of its groups, with the same files.
function expandSharedGroups(parts) {
  return parts.reduce(
    (paths, part) =>
      paths.flatMap(path =>
        isGroup(part)
          ? part
              .slice(1, -1)
              .split(',')
              .map(group => [...path, `(${group.trim()})`])
          : [[...path, part]],
      ),
    [[]],
  );
}

function addFile(root, parts, name, file) {
  let directory = root;
  for (const part of parts) {
    let next = directory.directories.get(part);
    if (next == null) {
      next = {files: new Map(), directories: new Map()};
      directory.directories.set(part, next);
    }
    directory = next;
  }
  const other = directory.files.get(name);
  if (other?.forThisPlatform === file.forThisPlatform) {
    throw new Error(
      `The route files "${other.key}" and "${file.key}" conflict on the route ` +
        `"/${[...parts, name].join('/')}". Remove or rename one of them.`,
    );
  }
  if (other == null || file.forThisPlatform) {
    directory.files.set(name, file);
  }
}

// The directory's routes, from its files' keys, `./notes/[id].tsx`: each file
// by its name without an extension, this platform's over the one for all, and
// each directory by its name, a shared group's in each of its groups. Leaves
// other platforms' files, declarations, and the router's special files, but
// `+not-found`; throws for two files of one route, and a file named as a
// group.
function directoryTree(keys) {
  const root = {files: new Map(), directories: new Map()};
  for (const key of keys) {
    if (key.endsWith('.d.ts')) {
      continue;
    }
    const parts = key.replace(/^\.\//, '').split('/');
    const base = parts.pop().replace(SOURCE, '');
    const platform = base.match(PLATFORM_SUFFIX)?.[1];
    const file = base.replace(PLATFORM_SUFFIX, '');
    if (platform != null && platform !== 'gtk') {
      continue;
    }
    if (isGroup(file)) {
      throw new Error(`Invalid route ${key}: a route can't end with a (group).`);
    }
    const isSpecial =
      (file.startsWith('+') && file !== NOT_FOUND) || parts.some(part => part.startsWith('+'));
    if (isSpecial) {
      continue;
    }
    for (const path of expandSharedGroups(parts)) {
      addFile(root, path, file, {key, forThisPlatform: platform === 'gtk'});
    }
  }
  return root;
}

module.exports = {
  catchAllParam,
  directoryTree,
  dynamicParam,
  isGroup,
  isNotFound,
  NOT_FOUND,
  SOURCE,
};
