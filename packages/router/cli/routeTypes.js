/**
 * Generates the types of an app's routes from its directory of routes, which
 * makes a wrong href a type error.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const OUTPUT = '.react-native-gtk/routes.d.ts';

const isGroup = segment => /^\(.+\)$/.test(segment);
const catchAll = segment => segment.match(/^\[\.\.\.(.+)\]$/)?.[1] ?? null;
const dynamic = segment =>
  catchAll(segment) == null ? (segment.match(/^\[(.+)\]$/)?.[1] ?? null) : null;

// Each page's segments, relative to the directory: no layouts, nor the
// router's special files.
function pages(directory, segments = []) {
  const found = [];
  const entries = fs
    .readdirSync(directory, {withFileTypes: true})
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.isDirectory()) {
      found.push(
        ...pages(path.join(directory, entry.name), [...segments, entry.name]),
      );
    } else if (/\.[jt]sx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const name = entry.name.replace(/\.[jt]sx?$/, '');
      if (name !== '_layout' && !name.startsWith('+')) {
        found.push(name === 'index' ? segments : [...segments, name]);
      }
    }
  }
  return found;
}

// A segment as text inside a template literal type.
const literal = segment => segment.replace(/[\\`$]/g, '\\$&');

const hrefOf = segments =>
  `\`/${segments
    .map(segment =>
      catchAll(segment) != null || dynamic(segment) != null
        ? '${string}'
        : literal(segment),
    )
    .join('/')}\``;

function paramsOf(segments) {
  const params = segments.flatMap(segment => {
    if (catchAll(segment) != null) {
      return [`${JSON.stringify(catchAll(segment))}: string[]`];
    }
    return dynamic(segment) != null
      ? [`${JSON.stringify(dynamic(segment))}: string`]
      : [];
  });
  return `{${params.join('; ')}}`;
}

// The file's text. A route is named by its path without groups, as a person
// writes it, and an href may also name its groups.
function routeTypes(directory) {
  const routes = new Map();
  for (const segments of pages(directory)) {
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

// Writes the file, if it changed, as editors and watchers react to a write.
function generateRouteTypes(root, routesDirectory = 'app') {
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

module.exports = {generateRouteTypes, routeTypes};
