import {
  createNavigationContainerRef,
  type NavigationState,
  type PartialState,
} from '@react-navigation/native';

import {type MatchedRoute, type Params, pathOfRoute} from './href';
import type {RouteNode} from './routes';

// What the router's API works from: the app's one navigation container, and its
// routes.
export const containerRef = createNavigationContainerRef<any>();

export const store: {root: RouteNode | null; initial: MatchedRoute[]} = {
  root: null,
  initial: [],
};

// React Navigation's params for telling a nested navigator what to show, which
// aren't the route's. Only a layout's route has them.
const NESTING_PARAMS = new Set(['screen', 'params', 'initial', 'path', 'state', 'pop']);

export function routeParams(params: object | undefined): Params {
  const entries = Object.entries(params ?? {});
  return Object.fromEntries(
    params != null && 'screen' in params
      ? entries.filter(([name]) => !NESTING_PARAMS.has(name))
      : entries,
  );
}

type State = NavigationState | PartialState<NavigationState>;

// The routes in focus, from the root layout's screen to the page. A nested
// navigator that hasn't mounted yet has its screen in its route's params.
export function focusedRoutes(): MatchedRoute[] {
  if (!containerRef.isReady()) {
    return store.initial;
  }
  const routes: MatchedRoute[] = [];
  let state: State | undefined = containerRef.getRootState();
  while (state != null) {
    const route: State['routes'][number] =
      state.routes[state.index ?? state.routes.length - 1];
    routes.push({name: route.name, params: routeParams(route.params)});
    const nested = route.params as {screen?: string; params?: object} | undefined;
    state =
      route.state ??
      (nested?.screen != null
        ? {routes: [{name: nested.screen, params: nested.params}]}
        : undefined);
  }
  return routes;
}

// The files' path in focus, with groups.
export const focusedSegments = () =>
  focusedRoutes().flatMap(route => route.name.split('/'));

export const currentPath = () =>
  focusedRoutes().flatMap(route => pathOfRoute(route.name, route.params));

// The directory a relative href starts from: the page's own.
export function relativeBase() {
  const path = currentPath();
  const page = focusedRoutes().at(-1)?.name.split('/').at(-1);
  return page === 'index' ? path : path.slice(0, -1);
}

const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyStateChange() {
  for (const listener of listeners) {
    listener();
  }
}
