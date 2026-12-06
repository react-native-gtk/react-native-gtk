/**
 * Generates the types of an app's routes from its directory of routes, which
 * makes a wrong href a type error.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {
  catchAllParam: catchAll,
  directoryTree,
  dynamicParam: dynamic,
  isGroup,
  NOT_FOUND,
  SOURCE,
} = require('../src/routeFiles');

const OUTPUT = '.react-native-gtk/routes.d.ts';

// The keys require.context gives the directory's files, `./notes/[id].tsx`,
// in order.
function fileKeys(directory) {
  const keys = [];
  const add = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      if (entry.isDirectory()) {
        add(path.join(dir, entry.name), `${prefix}${entry.name}/`);
      } else if (SOURCE.test(entry.name)) {
        keys.push(`${prefix}${entry.name}`);
      }
    }
  };
  add(directory, './');
  return keys.sort();
}

// Whether a layout's directory has a screen of its own to show, as the
// router's tree has it: a file, a directory with a layout, or one without
// whose files do.
function hasPages(directory) {
  return (
    [...directory.files.keys()].some(name => name !== '_layout' && name !== NOT_FOUND) ||
    [...directory.directories.values()].some(child => child.files.has('_layout') || hasPages(child))
  );
}

// Each page's segments, relative to the directory: no layouts, nor
// `+not-found`, but a layout without an index, which shows its first screen,
// as the root does, whose layout may have no file.
function pages(directory, segments = [], isLayout = true) {
  const found = [];
  for (const name of directory.files.keys()) {
    if (name !== '_layout' && name !== NOT_FOUND) {
      found.push(name === 'index' ? segments : [...segments, name]);
    }
  }
  if (isLayout && !directory.files.has('index') && hasPages(directory)) {
    found.push(segments);
  }
  for (const [part, child] of directory.directories) {
    found.push(...pages(child, [...segments, part], child.files.has('_layout')));
  }
  return found;
}

// A segment as text inside a template literal type.
const literal = segment => segment.replace(/[\\`$]/g, '\\$&');

const hrefOf = segments =>
  `\`/${segments
    .map(segment =>
      catchAll(segment) != null || dynamic(segment) != null ? '${string}' : literal(segment),
    )
    .join('/')}\``;

function paramsOf(segments) {
  const params = segments.flatMap(segment => {
    if (catchAll(segment) != null) {
      return [`${JSON.stringify(catchAll(segment))}: string[]`];
    }
    return dynamic(segment) != null ? [`${JSON.stringify(dynamic(segment))}: string`] : [];
  });
  return `{${params.join('; ')}}`;
}

// The file's text. A route is named by its path without groups, as a person
// writes it, and an href may also name its groups.
function routeTypes(directory) {
  const routes = new Map();
  for (const segments of pages(directoryTree(fileKeys(directory)))) {
    const visible = segments.filter(segment => !isGroup(segment));
    const name = `/${visible.join('/')}`;
    const route = routes.get(name) ?? {
      params: paramsOf(visible),
      hrefs: new Set([hrefOf(visible)]),
    };
    route.hrefs.add(hrefOf(segments));
    routes.set(name, route);
  }
  const lines = [...routes].map(
    ([name, {params, hrefs}]) =>
      `      ${JSON.stringify(name)}: {params: ${params}; href: ${[...hrefs].join(' | ')}};`,
  );
  return `// Generated from the app's routes. Don't edit it.
import '@react-native-gtk/router/src/typedRoutes';

declare module '@react-native-gtk/router/src/typedRoutes' {
  interface Register {
    routes: {
${lines.join('\n')}
    };
  }
}
`;
}

// The app's directory of routes, as Expo Router finds it: `src/app` if there
// is one, and `app` otherwise.
function defaultRoutesDirectory(root) {
  const source = path.join('src', 'app');
  return fs.statSync(path.join(root, source), {throwIfNoEntry: false})?.isDirectory()
    ? source
    : 'app';
}

// Writes the file, if it changed, as editors and watchers react to a write.
function generateRouteTypes(root, routesDirectory = defaultRoutesDirectory(root)) {
  const directory = path.resolve(root, routesDirectory);
  if (!fs.existsSync(directory)) {
    return;
  }
  const output = path.join(root, OUTPUT);
  const text = routeTypes(directory);
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== text) {
    fs.mkdirSync(path.dirname(output), {recursive: true});
    fs.writeFileSync(output, text);
  }
}

module.exports = {defaultRoutesDirectory, generateRouteTypes, routeTypes};
