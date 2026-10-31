import type {ComponentType} from 'react';

// What Metro's require.context gives for the app's directory.
export type RouteContext = {
  keys(): string[];
  (id: string): {
    default?: ComponentType<any>;
    unstable_settings?: {anchor?: string};
  };
};

// A screen of a layout: a file, or a directory with a _layout, whose screens
// are its children. A directory without one only adds to its files' names,
// such as `notes/[id]`.
export type RouteNode = {
  name: string;
  segments: string[];
  load: () => ComponentType<any>;
  // The screen a layout's stack has below any other it shows.
  anchor: () => string | undefined;
  children: RouteNode[] | null;
};

type RouteFile = {key: string; forThisPlatform: boolean};

type Directory = {
  files: Map<string, RouteFile>;
  directories: Map<string, Directory>;
};

export const isGroup = (segment: string) => /^\(.+\)$/.test(segment);
export const catchAllParam = (segment: string) =>
  segment.match(/^\[\.\.\.(.+)\]$/)?.[1] ?? null;
export const dynamicParam = (segment: string) =>
  catchAllParam(segment) == null
    ? (segment.match(/^\[(.+)\]$/)?.[1] ?? null)
    : null;

export const NOT_FOUND = '+not-found';

export const isNotFound = (name: string) =>
  name.split('/').at(-1) === NOT_FOUND;

const PLATFORM_SUFFIX = /\.(gtk|ios|android|web|native)$/;

// A shared group, `(a,b)`, is each of its groups, with the same files.
function expandSharedGroups(parts: string[]): string[][] {
  return parts.reduce<string[][]>(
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

function addFile(
  root: Directory,
  parts: string[],
  name: string,
  file: RouteFile,
) {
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

function directoryTree(context: RouteContext): Directory {
  const root: Directory = {files: new Map(), directories: new Map()};
  for (const key of context.keys()) {
    if (key.endsWith('.d.ts')) {
      continue;
    }
    const parts = key.replace(/^\.\//, '').split('/');
    const base = parts.pop()!.replace(/\.[jt]sx?$/, '');
    const platform = base.match(PLATFORM_SUFFIX)?.[1];
    const file = base.replace(PLATFORM_SUFFIX, '');
    if (platform != null && platform !== 'gtk') {
      continue;
    }
    if (isGroup(file)) {
      throw new Error(
        `Invalid route ${key}: a route can't end with a (group).`,
      );
    }
    const isSpecial =
      (file.startsWith('+') && file !== NOT_FOUND) ||
      parts.some(part => part.startsWith('+'));
    if (isSpecial) {
      continue;
    }
    for (const path of expandSharedGroups(parts)) {
      addFile(root, path, file, {key, forThisPlatform: platform === 'gtk'});
    }
  }
  return root;
}

function loader(context: RouteContext, key: string) {
  return () => {
    const component = context(key).default;
    if (component == null) {
      throw new Error(`The route ${key} has no default export.`);
    }
    return component;
  };
}

// Where a screen goes among its layout's, before any the layout orders itself:
// the index, then what is more specific.
function rank(node: RouteNode): number {
  const first = node.segments.find(segment => !isGroup(segment)) ?? '';
  if (first === NOT_FOUND) {
    return 4;
  }
  if (catchAllParam(first) != null) {
    return 3;
  }
  if (dynamicParam(first) != null) {
    return 2;
  }
  const leadsToIndex =
    first === 'index' ||
    (first === '' && node.children?.some(child => rank(child) === 0));
  return leadsToIndex ? 0 : 1;
}

function screens(
  context: RouteContext,
  directory: Directory,
  prefix: string,
): RouteNode[] {
  const nodes: RouteNode[] = [];
  for (const [file, {key}] of directory.files) {
    if (file !== '_layout') {
      const name = prefix + file;
      nodes.push({
        name,
        segments: name.split('/'),
        load: loader(context, key),
        anchor: () => undefined,
        children: null,
      });
    }
  }
  for (const [part, child] of directory.directories) {
    const name = prefix + part;
    const layout = child.files.get('_layout');
    if (layout == null) {
      nodes.push(...screens(context, child, `${name}/`));
    } else {
      nodes.push({
        name,
        segments: name.split('/'),
        load: loader(context, layout.key),
        anchor: () => context(layout.key).unstable_settings?.anchor,
        children: sorted(screens(context, child, '')),
      });
    }
  }
  return prefix === '' ? sorted(nodes) : nodes;
}

function sorted(nodes: RouteNode[]) {
  return nodes.sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name),
  );
}

// The app's routes, from its directory, with the defaults for a root without a
// _layout or a +not-found.
export function routeTree(
  context: RouteContext,
  defaults: {layout: ComponentType<any>; notFound: ComponentType<any>},
): RouteNode {
  const directory = directoryTree(context);
  const layout = directory.files.get('_layout');
  const children = screens(context, directory, '');
  if (!children.some(child => child.name === NOT_FOUND)) {
    children.push({
      name: NOT_FOUND,
      segments: [NOT_FOUND],
      load: () => defaults.notFound,
      anchor: () => undefined,
      children: null,
    });
  }
  return {
    name: '',
    segments: [],
    load: layout == null ? () => defaults.layout : loader(context, layout.key),
    anchor: () =>
      layout == null ? undefined : context(layout.key).unstable_settings?.anchor,
    children,
  };
}
