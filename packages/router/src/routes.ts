import type {ComponentType} from 'react';

import {
  catchAllParam,
  type Directory,
  directoryTree,
  dynamicParam,
  isGroup,
  NOT_FOUND,
} from './routeFiles';

/**
 * The props of a route file's `ErrorBoundary` export, which shows in the
 * route's place, under its header, when it throws while rendering. A
 * layout's shows for its pages too, unless they have their own.
 *
 * @example
 * ```tsx
 * export function ErrorBoundary({error, retry}: ErrorBoundaryProps) {
 *   return (
 *     <StatusPage title="Couldn't Load the Note" description={error.message}>
 *       <Button title="Try Again" shape="pill" onPress={retry} />
 *     </StatusPage>
 *   );
 * }
 * ```
 */
export type ErrorBoundaryProps = {
  /** What the route threw. */
  error: Error;
  /** Renders the route again. */
  retry: () => void;
};

/**
 * The app's directory of routes, as Metro's `require.context` gives it, for
 * {@link RouterRoot}'s `context`.
 */
export type RouteContext = {
  /** The routes' files, relative to the directory, such as `./index.tsx`. */
  keys(): string[];
  (id: string): {
    default?: ComponentType<any>;
    ErrorBoundary?: ComponentType<ErrorBoundaryProps>;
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
  // What shows instead of the route, and the routes in it, when one throws.
  errorBoundary: () => ComponentType<ErrorBoundaryProps> | undefined;
  children: RouteNode[] | null;
};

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
    first === 'index' || (first === '' && node.children?.some(child => rank(child) === 0));
  return leadsToIndex ? 0 : 1;
}

function screens(context: RouteContext, directory: Directory, prefix: string): RouteNode[] {
  const nodes: RouteNode[] = [];
  for (const [file, {key}] of directory.files) {
    if (file !== '_layout') {
      const name = prefix + file;
      nodes.push({
        name,
        segments: name.split('/'),
        load: loader(context, key),
        anchor: () => undefined,
        errorBoundary: () => context(key).ErrorBoundary,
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
        errorBoundary: () => context(layout.key).ErrorBoundary,
        children: sorted(screens(context, child, '')),
      });
    }
  }
  return prefix === '' ? sorted(nodes) : nodes;
}

function sorted(nodes: RouteNode[]) {
  return nodes.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

// The app's routes, from its directory, with the defaults for a root without a
// _layout or a +not-found.
export function routeTree(
  context: RouteContext,
  defaults: {layout: ComponentType<any>; notFound: ComponentType<any>},
): RouteNode {
  const directory = directoryTree(context.keys());
  const layout = directory.files.get('_layout');
  const children = screens(context, directory, '');
  if (!children.some(child => child.name === NOT_FOUND)) {
    children.push({
      name: NOT_FOUND,
      segments: [NOT_FOUND],
      load: () => defaults.notFound,
      anchor: () => undefined,
      errorBoundary: () => undefined,
      children: null,
    });
  }
  return {
    name: '',
    segments: [],
    load: layout == null ? () => defaults.layout : loader(context, layout.key),
    anchor: () => (layout == null ? undefined : context(layout.key).unstable_settings?.anchor),
    errorBoundary: () => (layout == null ? undefined : context(layout.key).ErrorBoundary),
    children,
  };
}
