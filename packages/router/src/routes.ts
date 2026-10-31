import type {ComponentType} from 'react';

// What Metro's require.context gives for the app's directory.
export type RouteContext = {
  keys(): string[];
  (id: string): {default?: ComponentType<any>};
};

// A screen of a layout: a file, or a directory with a _layout, whose screens
// are its children. A directory without one only adds to its files' names,
// such as `notes/[id]`.
export type RouteNode = {
  name: string;
  segments: string[];
  load: () => ComponentType<any>;
  children: RouteNode[] | null;
};

type Directory = {
  files: Map<string, string>;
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

function directoryTree(context: RouteContext): Directory {
  const root: Directory = {files: new Map(), directories: new Map()};
  for (const key of context.keys()) {
    if (key.endsWith('.d.ts')) {
      continue;
    }
    const parts = key.replace(/^\.\//, '').split('/');
    const file = parts.pop()!.replace(/\.[jt]sx?$/, '');
    let directory = root;
    for (const part of parts) {
      let next = directory.directories.get(part);
      if (next == null) {
        next = {files: new Map(), directories: new Map()};
        directory.directories.set(part, next);
      }
      directory = next;
    }
    if (!file.startsWith('+') || file === NOT_FOUND) {
      directory.files.set(file, key);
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
  for (const [file, key] of directory.files) {
    if (file !== '_layout') {
      const name = prefix + file;
      nodes.push({
        name,
        segments: name.split('/'),
        load: loader(context, key),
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
        load: loader(context, layout),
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
      children: null,
    });
  }
  return {
    name: '',
    segments: [],
    load: layout == null ? () => defaults.layout : loader(context, layout),
    children,
  };
}
