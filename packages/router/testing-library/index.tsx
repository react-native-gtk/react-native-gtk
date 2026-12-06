/**
 * `@react-native-gtk/router/testing-library`: the routes in Jest, with React
 * Native Testing Library, as Expo Router's `expo-router/testing-library`
 * has them. Importing it adds its matchers to `expect`.
 */

import {act, render, type RenderOptions} from '@testing-library/react-native';
import type {ComponentType} from 'react';
import {AppRegistry} from 'react-native';

import {catchAllParam, dynamicParam} from '../src/routes';
import type {Href} from '../src/typedRoutes';
import {type Params, type Router, router, RouterRoot, type RouteContext} from '../src';
import type {WindowOptions} from '../src/router';
import {currentStore} from '../src/windows';
import {routeFiles} from './files';

export * from '@testing-library/react-native';

// A route's module: its component, or what a file exports.
type RouteModule = ComponentType<any> | {default?: ComponentType<any>; unstable_settings?: object};

// The routes, by their paths in the routes directory, without an extension:
// `index`, `notes/[id]`, `(tabs)/_layout`.
type Routes = Record<string, RouteModule>;

type RouterOptions = RenderOptions & {
  // The page to start at.
  initialUrl?: string;
};

const SOURCE = /\.[jt]sx?$/;

const moduleOf = (route: RouteModule) => (typeof route === 'function' ? {default: route} : route);

// The routes as the router takes them, as Metro's require.context gives them:
// each by its key, `./` and its path.
function contextOf(
  routes: string | string[] | Routes | {appDir: string; overrides?: Routes},
): RouteContext {
  const modules = new Map<string, () => object>();
  const addRoutes = (inline: Routes) => {
    for (const [name, route] of Object.entries(inline)) {
      for (const key of modules.keys()) {
        if (key.replace(SOURCE, '') === `./${name}`) {
          modules.delete(key);
        }
      }
      modules.set(`./${name}`, () => moduleOf(route));
    }
  };
  const addDirectory = (directory: string) => {
    for (const [name, load] of Object.entries(routeFiles(directory))) {
      modules.set(`./${name}`, load);
    }
  };
  if (typeof routes === 'string') {
    addDirectory(routes);
  } else if (Array.isArray(routes)) {
    addRoutes(Object.fromEntries(routes.map(name => [name, () => null])));
  } else if (typeof routes.appDir === 'string') {
    addDirectory(routes.appDir);
    addRoutes((routes.overrides ?? {}) as Routes);
  } else {
    addRoutes(routes as Routes);
  }
  return Object.assign((key: string) => modules.get(key)!(), {
    keys: () => [...modules.keys()],
  }) as RouteContext;
}

// Renders the routes, as the app does, starting at `initialUrl`, or `/`. They
// are inline, by their paths (`{index: Home, 'notes/[id]': Note}`), paths
// alone, whose screens show nothing, a directory of route files, relative to
// the directory Jest runs in (`'./app'`), or one with `overrides` of some of
// its files.
// The routes' windows open as the app's do, of a component of their own,
// which the window module's mock opens without showing.
export async function renderRouter(
  routes: string | string[] | Routes | {appDir: string; overrides?: Routes},
  {initialUrl, ...options}: RouterOptions = {},
) {
  const context = contextOf(routes);
  AppRegistry.registerComponent(TEST_APP, () => ({initialHref}: {initialHref?: string}) => (
    <RouterRoot context={context} appKey={TEST_APP} initialHref={initialHref} />
  ));
  return render(
    <RouterRoot context={context} appKey={TEST_APP} initialHref={initialUrl} />,
    options,
  );
}

const TEST_APP = 'RouterTestApp';

// The router, whose navigation a test awaits: each settles the app before it
// returns.
export const testRouter = {
  navigate: (href: Href) => act(async () => router.navigate(href)),
  push: (href: Href) => act(async () => router.push(href)),
  replace: (href: Href) => act(async () => router.replace(href)),
  dismissTo: (href: Href) => act(async () => router.dismissTo(href)),
  back: () => act(async () => router.back()),
  dismiss: (count?: number) => act(async () => router.dismiss(count)),
  dismissAll: () => act(async () => router.dismissAll()),
  setParams: (params: Params) => act(async () => router.setParams(params)),
  openWindow: (href: Href, options?: WindowOptions) =>
    act(async () => router.openWindow(href, options)),
  canGoBack: () => router.canGoBack(),
  canDismiss: () => router.canDismiss(),
} satisfies Record<keyof Router, unknown>;

// What the hooks give, of the page in focus in the rendered window.
const focusedRoutes = () => currentStore()?.focusedRoutes() ?? [];
const pathname = () => `/${currentStore()?.currentPath().join('/') ?? ''}`;
const segments = () =>
  focusedRoutes()
    .flatMap(route => route.name.split('/'))
    .filter(segment => segment !== 'index');
const searchParams = (): Params => focusedRoutes().at(-1)?.params ?? {};

// The pathname, with the params its routes' names don't hold as a query.
function pathnameWithParams() {
  const inPath = new Set(
    focusedRoutes().flatMap(route =>
      route.name
        .split('/')
        .flatMap(segment => catchAllParam(segment) ?? dynamicParam(segment) ?? []),
    ),
  );
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(searchParams())) {
    if (!inPath.has(name)) {
      for (const each of [value].flat()) {
        query.append(name, String(each));
      }
    }
  }
  const search = query.toString();
  return search === '' ? pathname() : `${pathname()}?${search}`;
}

function matches(
  context: jest.MatcherContext,
  name: string,
  received: unknown,
  expected: unknown,
): jest.CustomMatcherResult {
  if (!currentStore()?.containerRef.isReady()) {
    return {pass: false, message: () => `${name}: renderRouter hasn't rendered the routes`};
  }
  const pass = context.equals(received, expected);
  return {
    pass,
    message: () =>
      `${context.utils.matcherHint(name, 'screen')}\n\n` +
      `Expected: ${context.isNot ? 'not ' : ''}${context.utils.printExpected(expected)}\n` +
      `Received: ${context.utils.printReceived(received)}`,
  };
}

expect.extend({
  toHavePathname(_screen: unknown, expected: string) {
    return matches(this, 'toHavePathname', pathname(), expected);
  },
  toHavePathnameWithParams(_screen: unknown, expected: string) {
    return matches(this, 'toHavePathnameWithParams', pathnameWithParams(), expected);
  },
  toHaveSegments(_screen: unknown, expected: string[]) {
    return matches(this, 'toHaveSegments', segments(), expected);
  },
  toHaveSearchParams(_screen: unknown, expected: Params) {
    return matches(this, 'toHaveSearchParams', searchParams(), expected);
  },
});

declare global {
  namespace jest {
    interface Matchers<R> {
      // The page in focus: its path, as usePathname gives it.
      toHavePathname(pathname: string): R;
      // Its path with its search params, as a URL has them.
      toHavePathnameWithParams(pathnameWithParams: string): R;
      // Its routes' segments, as useSegments gives them.
      toHaveSegments(segments: string[]): R;
      // Its params, as useGlobalSearchParams gives them.
      toHaveSearchParams(params: Params): R;
    }
  }
}
