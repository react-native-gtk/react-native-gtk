import {
  catchAllParam,
  dynamicParam,
  isGroup,
  NOT_FOUND,
  type RouteNode,
} from './routes';

export type Params = Record<string, string | string[]>;

export type Href =
  | string
  | {
      pathname: string;
      params?: Record<string, string | number | (string | number)[]>;
    };

// A route of the chain, from the root layout's screen to the page, that an
// href leads to. Each has all its params, as a layout may use them too.
export type MatchedRoute = {name: string; params: Params};

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

function addQuery(params: Params, name: string, value: string) {
  const existing = params[name];
  if (existing == null) {
    params[name] = value;
  } else {
    params[name] = [existing, value].flat();
  }
}

// An href's path, resolved against the directory it's relative to, and its
// query.
export function parseHref(
  href: Href,
  base: string[],
): {path: string[]; query: Params} {
  const query: Params = {};
  let pathname: string;
  let substitutions: Params = {};
  if (typeof href === 'string') {
    const [withoutHash] = href.split('#');
    const [path, search] = withoutHash.split('?');
    pathname = path;
    for (const pair of (search ?? '').split('&').filter(Boolean)) {
      const [name, value = ''] = pair.split('=');
      addQuery(query, decode(name), decode(value.replace(/\+/g, ' ')));
    }
  } else {
    pathname = href.pathname;
    for (const [name, value] of Object.entries(href.params ?? {})) {
      substitutions[name] = Array.isArray(value)
        ? value.map(String)
        : String(value);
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

type Candidate = {
  routes: {name: string}[];
  params: Params;
  // How specific each part of the path's match is, for choosing between them.
  scores: number[];
};

const STATIC = 3;
const DYNAMIC = 2;
const CATCH_ALL = 1;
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
      params.notFound = path.slice(index);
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

function candidates(node: RouteNode, path: string[]): Candidate[] {
  const found: Candidate[] = [];
  for (const child of node.children ?? []) {
    const match = matchName(child, path);
    if (match == null) {
      continue;
    }
    if (child.children == null) {
      if (match.rest.length === 0) {
        found.push({
          routes: [{name: child.name}],
          params: match.params,
          scores: match.scores,
        });
      }
      continue;
    }
    for (const inner of candidates(child, match.rest)) {
      found.push({
        routes: [{name: child.name}, ...inner.routes],
        params: {...match.params, ...inner.params},
        scores: [...match.scores, ...inner.scores],
      });
    }
  }
  return found;
}

function isMoreSpecific(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? -1) - (b[i] ?? -1);
    if (difference !== 0) {
      return difference > 0;
    }
  }
  return false;
}

// The routes an href leads to: the most specific match, as static parts win
// over dynamic ones, and those over catch-alls. The nearest +not-found has what
// matches nothing, and the root always has one.
export function matchHref(
  root: RouteNode,
  path: string[],
  query: Params,
): MatchedRoute[] {
  let best: Candidate | null = null;
  for (const candidate of candidates(root, path)) {
    if (best == null || isMoreSpecific(candidate.scores, best.scores)) {
      best = candidate;
    }
  }
  const {routes, params} = best!;
  return routes.map(({name}) => ({name, params: {...query, ...params}}));
}

// The path a route's name stands for, with its params.
export function pathOfRoute(name: string, params: Params | undefined): string[] {
  const path: string[] = [];
  for (const segment of name.split('/')) {
    const catchAll = catchAllParam(segment);
    const dynamic = dynamicParam(segment);
    if (segment === NOT_FOUND) {
      path.push(...[params?.notFound ?? []].flat());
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
export function sameNameParams(
  name: string,
  a: object | undefined,
  b: object | undefined,
) {
  return name.split('/').every(segment => {
    const param = catchAllParam(segment) ?? dynamicParam(segment);
    return (
      param == null ||
      JSON.stringify((a as Params | undefined)?.[param]) ===
        JSON.stringify((b as Params | undefined)?.[param])
    );
  });
}
