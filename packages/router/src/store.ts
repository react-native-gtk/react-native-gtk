import {
  createNavigationContainerRef,
  type NavigationState,
  type PartialState,
} from '@react-navigation/native';
import {createContext} from 'react';

import {type MatchedRoute, type Params, pathOfRoute} from './href';
import type {RouteNode} from './routes';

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

// What a window's router works from: its navigation container, and the app's
// routes. Each RouterRoot has one.
export class RouterStore {
  readonly containerRef = createNavigationContainerRef<any>();
  // What the app registered its RouterRoot as, which openWindow opens.
  readonly appKey: string | null;
  // The app's URL schemes, whose URLs are its pages.
  readonly schemes: readonly string[];
  root: RouteNode | null = null;
  initial: MatchedRoute[] = [];
  private listeners = new Set<() => void>();
  // What asks to navigate before the container is ready, such as a Redirect
  // in the first screen, waits until it is.
  private pending: (() => void)[] = [];

  constructor(appKey: string | null, schemes: readonly string[]) {
    this.appKey = appKey;
    this.schemes = schemes;
  }

  // The routes in focus, from the root layout's screen to the page. A nested
  // navigator that hasn't mounted yet has its screen in its route's params.
  focusedRoutes(): MatchedRoute[] {
    if (!this.containerRef.isReady()) {
      return this.initial;
    }
    const routes: MatchedRoute[] = [];
    let state: State | undefined = this.containerRef.getRootState();
    while (state != null) {
      const route: State['routes'][number] = state.routes[state.index ?? state.routes.length - 1];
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

  // The path in focus, as its segments, with its params.
  private path(): string[] {
    return this.focusedRoutes().flatMap(route => pathOfRoute(route.name, route.params));
  }

  // The path in focus, without groups or the query: usePathname's.
  pathname(): string {
    return `/${this.path().join('/')}`;
  }

  // The files' path in focus, with groups and dynamic segments as they're
  // named, without an index: useSegments'.
  segments(): string[] {
    return this.focusedRoutes()
      .flatMap(route => route.name.split('/'))
      .filter(segment => segment !== 'index');
  }

  // The params of the page in focus: useGlobalSearchParams'.
  searchParams(): Params {
    return this.focusedRoutes().at(-1)?.params ?? {};
  }

  // The directory a relative href starts from: the page's own.
  relativeBase(): string[] {
    const path = this.path();
    const page = this.focusedRoutes().at(-1)?.name.split('/').at(-1);
    return page === 'index' ? path : path.slice(0, -1);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  notifyStateChange = () => {
    this.listeners.forEach(listener => listener());
  };

  whenReady(action: () => void) {
    if (this.containerRef.isReady()) {
      action();
    } else {
      this.pending.push(action);
    }
  }

  runPendingNavigation = () => {
    const actions = this.pending;
    this.pending = [];
    actions.forEach(action => action());
  };
}

// The store of the window a component is in.
export const RouterStoreContext = createContext<RouterStore | null>(null);
