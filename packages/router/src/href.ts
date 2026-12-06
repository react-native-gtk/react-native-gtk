import {catchAllParam, dynamicParam, isGroup, isNotFound, NOT_FOUND} from './routeFiles';
import type {RouteNode} from './routes';
import type {SearchParams, UntypedHref} from './typedRoutes';

/**
 * A route's params, by name: each a string, or an array of them for a
 * catch-all segment or a repeated query param.
 */
export type Params = SearchParams;

// A route of the chain, from the root layout's screen to the page, that an
// href leads to. Each has all its params, as a layout may use them too.
export type MatchedRoute = {
  name: string;
  params: Params;
  // The screen the route's layout has below the others, if any.
  anchor?: string;
};

// The param with what matches no route, in a +not-found's.
const NOT_FOUND_PARAM = 'not-found';

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

// A query's name or value, where `+` is a space.
const decodeQuery = (value: string) => decode(value.replace(/\+/g, ' '));

// The text before the first `separator`, and the rest after it, if it has one:
// only the first `?` starts the query, and only the first `=` ends a name.
function splitAtFirst(text: string, separator: string): [string, string | null] {
  const index = text.indexOf(separator);
  return index < 0 ? [text, null] : [text.slice(0, index), text.slice(index + 1)];
}

function addQuery(params: Params, name: string, value: string) {
  const existing = params[name];
  if (existing == null) {
    params[name] = value;
  } else {
    params[name] = [existing, value].flat();
  }
}

// What leaves the app, for the desktop to open.
export function isExternalHref(href: UntypedHref) {
  const text = typeof href === 'string' ? href : href.pathname;
  return /^([\w+.-]+:\/\/|mailto:|tel:)/.test(text);
}

// The href of a URL with one of the app's `schemes`, which the desktop opens
// the app with: `myapp://notes/1` and `myapp:notes/1` are `/notes/1`, as in
// Expo Router. Null for any other URL, such as a file's.
export function hrefOfUrl(url: string, schemes: readonly string[]): string | null {
  const colon = url.indexOf(':');
  if (colon < 0 || !schemes.includes(url.slice(0, colon).toLowerCase())) {
    return null;
  }
  return `/${url.slice(colon + 1).replace(/^\/+/, '')}`;
}

// An href's path, resolved against the directory it's relative to, and its
// query.
export function parseHref(href: UntypedHref, base: string[]): {path: string[]; query: Params} {
  const query: Params = {};
  let pathname: string;
  const substitutions: Params = {};
  if (typeof href === 'string') {
    const [withoutHash] = splitAtFirst(href, '#');
    const [path, search] = splitAtFirst(withoutHash, '?');
    pathname = path;
    for (const pair of (search ?? '').split('&').filter(Boolean)) {
      const [name, value] = splitAtFirst(pair, '=');
      addQuery(query, decodeQuery(name), decodeQuery(value ?? ''));
    }
  } else {
    pathname = href.pathname;
    for (const [name, value] of Object.entries(href.params ?? {})) {
      if (value != null) {
        substitutions[name] = Array.isArray(value) ? value.map(String) : String(value);
      }
    }
  }
  const path = pathname.startsWith('/') ? [] : [...base];
  for (const part of pathname.split('/').filter(Boolean)) {
    const catchAll = catchAllParam(part);
    const dynamic = dynamicParam(part);
    if (part === '..') {
      path.pop();
    } else if (part === '.') {
      continue;
    } else if (catchAll != null && substitutions[catchAll] != null) {
      path.push(...[substitutions[catchAll]].flat());
      delete substitutions[catchAll];
    } else if (dynamic != null && substitutions[dynamic] != null) {
      path.push(String(substitutions[dynamic]));
      delete substitutions[dynamic];
    } else {
      path.push(typeof href === 'string' ? decode(part) : part);
    }
  }
  return {path, query: {...query, ...substitutions}};
}

// The absolute href of a resolved path and its query, which parseHref reads
// back as they are.
export function hrefOfPath(path: string[], query: Params): string {
  const pathname = `/${path.map(encodeURIComponent).join('/')}`;
  const search = Object.entries(query)
    .flatMap(([name, value]) =>
      [value].flat().map(each => `${encodeURIComponent(name)}=${encodeURIComponent(each)}`),
    )
    .join('&');
  return search === '' ? pathname : `${pathname}?${search}`;
}

type Candidate = {
  nodes: RouteNode[];
  params: Params;
  // How specific each part of the path's match is, for choosing between them.
  scores: number[];
};

const STATIC = 3;
const DYNAMIC = 2;
const CATCH_ALL = 1;
const FIRST_SCREEN = 1;
const FALLBACK = 0;

// How a screen's name matches the start of the path, if it does.
function matchName(node: RouteNode, path: string[]) {
  const params: Params = {};
  const scores: number[] = [];
  let index = 0;
  for (const segment of node.segments) {
    const catchAll = catchAllParam(segment);
    const dynamic = dynamicParam(segment);
    if (segment === NOT_FOUND) {
      params[NOT_FOUND_PARAM] = path.slice(index);
      scores.push(...path.slice(index).map(() => FALLBACK), FALLBACK);
      index = path.length;
    } else if (isGroup(segment)) {
      // A group adds nothing to a path, but an href may name it.
      if (path[index] === segment) {
        scores.push(STATIC);
        index++;
      }
    } else if (segment === 'index' && node.children == null) {
      scores.push(STATIC);
    } else if (catchAll != null) {
      if (index >= path.length) {
        return null;
      }
      params[catchAll] = path.slice(index);
      scores.push(...path.slice(index).map(() => CATCH_ALL));
      index = path.length;
    } else if (dynamic != null) {
      if (index >= path.length) {
        return null;
      }
      params[dynamic] = path[index++];
      scores.push(DYNAMIC);
    } else if (path[index] === segment) {
      scores.push(STATIC);
      index++;
    } else {
      return null;
    }
  }
  return {params, scores, rest: path.slice(index)};
}

const hasPages = (node: RouteNode) =>
  node.children?.some(child => !isNotFound(child.name)) ?? false;

function candidates(node: RouteNode, path: string[]): Candidate[] {
  const found: Candidate[] = [];
  for (const child of node.children ?? []) {
    const match = matchName(child, path);
    if (match == null) {
      continue;
    }
    if (child.children == null) {
      if (match.rest.length === 0) {
        found.push({nodes: [child], params: match.params, scores: match.scores});
      }
      continue;
    }
    for (const inner of candidates(child, match.rest)) {
      found.push({
        nodes: [child, ...inner.nodes],
        params: {...match.params, ...inner.params},
        scores: [...match.scores, ...inner.scores],
      });
    }
    // A layout without an index shows its navigator's first screen.
    if (match.rest.length === 0 && hasPages(child)) {
      found.push({
        nodes: [child],
        params: match.params,
        scores: [...match.scores, FIRST_SCREEN],
      });
    }
  }
  return found;
}

// How one match's scores compare to another's: above zero if it's more specific.
function compareScores(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? -1) - (b[i] ?? -1);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

// How many of a match's segments are where the app is now.
function sharedSegments(candidate: Candidate, focused: string[]) {
  const segments = candidate.nodes.flatMap(node => node.segments);
  let shared = 0;
  while (
    shared < segments.length &&
    shared < focused.length &&
    segments[shared] === focused[shared]
  ) {
    shared++;
  }
  return shared;
}

// The routes an href leads to: the most specific match, as static parts win
// over dynamic ones, and those over catch-alls; among equals, the one nearest
// where the app is, so that a shared route stays in its group. The nearest
// +not-found has what matches nothing, and the root always has one.
//
// No routes means the root's navigator's first screen, for a root without an
// index.
export function matchHref(
  root: RouteNode,
  path: string[],
  query: Params,
  focused: string[] = [],
): MatchedRoute[] {
  const all = candidates(root, path);
  if (path.length === 0 && hasPages(root)) {
    all.push({nodes: [], params: {}, scores: [FIRST_SCREEN]});
  }
  let best: Candidate | null = null;
  for (const candidate of all) {
    const difference = best == null ? 1 : compareScores(candidate.scores, best.scores);
    if (
      difference > 0 ||
      (difference === 0 && sharedSegments(candidate, focused) > sharedSegments(best!, focused))
    ) {
      best = candidate;
    }
  }
  const {nodes, params} = best!;
  for (const name of Object.keys(params)) {
    if (name in query) {
      console.warn(
        `The href to /${path.join('/')} gives the param "${name}" in its ` +
          'path and its query: the path wins.',
      );
    }
  }
  return nodes.map(node => {
    const anchor = node.anchor();
    return {
      name: node.name,
      params: {...query, ...params},
      ...(anchor != null ? {anchor} : {}),
    };
  });
}

// The path a route's name stands for, with its params.
export function pathOfRoute(name: string, params: Params | undefined): string[] {
  const path: string[] = [];
  for (const segment of name.split('/')) {
    const catchAll = catchAllParam(segment);
    const dynamic = dynamicParam(segment);
    if (segment === NOT_FOUND) {
      path.push(...[params?.[NOT_FOUND_PARAM] ?? []].flat());
    } else if (catchAll != null) {
      path.push(...[params?.[catchAll] ?? []].flat());
    } else if (dynamic != null) {
      path.push(String(params?.[dynamic] ?? ''));
    } else if (!isGroup(segment) && segment !== 'index') {
      path.push(segment);
    }
  }
  return path;
}

// The params that tell apart two pages of a route: its name's own.
export function sameNameParams(name: string, a: object | undefined, b: object | undefined) {
  return name.split('/').every(segment => {
    const param = catchAllParam(segment) ?? dynamicParam(segment);
    return (
      param == null ||
      JSON.stringify((a as Params | undefined)?.[param]) ===
        JSON.stringify((b as Params | undefined)?.[param])
    );
  });
}
