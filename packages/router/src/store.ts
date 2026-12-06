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
  root: RouteNode | null = null;
  initial: MatchedRoute[] = [];
  private listeners = new Set<() => void>();
  // What asks to navigate before the container is ready, such as a Redirect
  // in the first screen, waits until it is.
  private pending: (() => void)[] = [];

  constructor(appKey: string | null) {
    this.appKey = appKey;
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

  // The files' path in focus, with groups.
  focusedSegments() {
    return this.focusedRoutes().flatMap(route => route.name.split('/'));
  }

  currentPath() {
    return this.focusedRoutes().flatMap(route => pathOfRoute(route.name, route.params));
  }

  // The directory a relative href starts from: the page's own.
  relativeBase() {
    const path = this.currentPath();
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

// The windows' stores, the most recently active first: the current store, which
// the router module's own `router` and the URLs the app is opened with go to,
// is the active window's.
const stores: RouterStore[] = [];
// What waits for a store, as the router acts before any RouterRoot mounts.
let waiting: ((store: RouterStore) => void)[] = [];

export function addStore(store: RouterStore) {
  stores.push(store);
  const actions = waiting;
  waiting = [];
  actions.forEach(action => action(store));
}

export function activateStore(store: RouterStore) {
  const index = stores.indexOf(store);
  if (index > 0) {
    stores.splice(index, 1);
    stores.unshift(store);
  }
}

export function removeStore(store: RouterStore) {
  const index = stores.indexOf(store);
  if (index >= 0) {
    stores.splice(index, 1);
  }
}

export const currentStore = (): RouterStore | undefined => stores[0];

// Runs `action` with the current store, once there is one.
export function withCurrentStore(action: (store: RouterStore) => void) {
  const store = currentStore();
  if (store != null) {
    action(store);
  } else {
    waiting.push(action);
  }
}
