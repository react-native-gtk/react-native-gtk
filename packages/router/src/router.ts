import {
  CommonActions,
  type NavigationState,
  StackActions,
} from '@react-navigation/native';
import {Linking} from 'react-native';

import {
  isExternalHref,
  matchHref,
  type MatchedRoute,
  parseHref,
  type Params,
  sameNameParams,
} from './href';
import {containerRef, focusedSegments, relativeBase, store} from './store';
import type {Href, UntypedHref} from './typedRoutes';

// React Navigation's params that show the rest of the routes, from a route. A
// layout with an anchor keeps it below the screen: `initial: false`.
export function nestedParams(routes: MatchedRoute[]): object {
  const [route, ...rest] = routes;
  if (rest.length === 0) {
    return route.params;
  }
  return {
    ...route.params,
    screen: rest[0].name,
    params: nestedParams(rest),
    ...(route.anchor != null ? {initial: false} : {}),
  };
}

type Kind = 'navigate' | 'push' | 'replace' | 'dismissTo';

// The tab instead of the one shown, which leaves the tabs' history: the action
// is one, as a later one would act on the state before it.
function replaceTab(
  state: NavigationState,
  name: string,
  params: object,
  dispatch: (action: object) => void,
) {
  const index = state.routes.findIndex(route => route.name === name);
  if (index < 0) {
    return;
  }
  const focused = state.routes[state.index].key;
  const target = state.routes[index].key;
  const history = (state.history as {type: string; key?: string}[]).filter(
    entry => entry.key !== focused && entry.key !== target,
  );
  dispatch(
    CommonActions.reset({
      ...state,
      index,
      routes: state.routes.map((route, i) =>
        i === index ? {...route, params} : route,
      ),
      history: [...history, {type: 'route', key: target}],
    } as never),
  );
}

// The page's index in a stack: the last with that route and its params.
function indexInStack(state: NavigationState, route: MatchedRoute) {
  for (let index = state.routes.length - 1; index >= 0; index--) {
    const other = state.routes[index];
    if (
      other.name === route.name &&
      sameNameParams(route.name, other.params, route.params)
    ) {
      return index;
    }
  }
  return -1;
}

function dispatchTo(
  state: NavigationState,
  routes: MatchedRoute[],
  kind: Kind,
) {
  const {name} = routes[0];
  const params = nestedParams(routes);
  const dispatch = (action: object) =>
    containerRef.dispatch({...action, target: state.key} as never);
  if (state.type !== 'stack') {
    if (kind === 'replace') {
      replaceTab(state, name, params, dispatch);
    } else {
      dispatch(CommonActions.navigate(name, params));
    }
    return;
  }
  if (kind === 'push') {
    dispatch(StackActions.push(name, params));
    return;
  }
  if (kind === 'replace') {
    dispatch(StackActions.replace(name, params));
    return;
  }
  // Back to that page if the stack has it: another note isn't the note shown.
  const found = indexInStack(state, routes[0]);
  if (found < 0) {
    dispatch(
      kind === 'dismissTo'
        ? StackActions.replace(name, params)
        : StackActions.push(name, params),
    );
    return;
  }
  if (found < state.index) {
    dispatch(StackActions.pop(state.index - found));
  }
  dispatch(CommonActions.navigate(name, params));
}

// Acts in the deepest navigator that already shows the routes' start, where they
// part from what's in focus.
function go(href: UntypedHref, kind: Kind) {
  const {path, query} = parseHref(href, relativeBase());
  let routes = matchHref(store.root!, path, query, focusedSegments());
  let state = containerRef.getRootState() as NavigationState;
  if (routes.length === 0) {
    routes = [{name: state.routeNames[0], params: {}}];
  }
  let depth = 0;
  while (depth < routes.length - 1) {
    const focused = state.routes[state.index];
    const nested = focused.state as NavigationState | undefined;
    if (
      focused.name !== routes[depth].name ||
      nested?.key == null ||
      !sameNameParams(focused.name, focused.params, routes[depth].params)
    ) {
      break;
    }
    state = nested;
    depth++;
  }
  dispatchTo(state, routes.slice(depth), kind);
}

// What asks to navigate before the container is ready, such as a Redirect in
// the first screen, waits until it is.
let pending: (() => void)[] = [];

export function runPendingNavigation() {
  const actions = pending;
  pending = [];
  for (const action of actions) {
    action();
  }
}

function whenReady(action: () => void) {
  if (containerRef.isReady()) {
    action();
  } else {
    pending.push(action);
  }
}

function open(href: Href, kind: Kind) {
  if (isExternalHref(href as UntypedHref)) {
    const url = typeof href === 'string' ? href : (href as {pathname: string}).pathname;
    Linking.openURL(url);
  } else {
    whenReady(() => go(href as UntypedHref, kind));
  }
}

// The deepest stack in focus, if any.
function focusedStack() {
  let state = containerRef.getRootState() as NavigationState | undefined;
  let stack: NavigationState | null = null;
  while (state != null) {
    if (state.type === 'stack') {
      stack = state;
    }
    state = state.routes[state.index].state as NavigationState | undefined;
  }
  return stack;
}

export const router = {
  // To that page: back to it if the stack has it, or pushed if not. An href to
  // another app, such as `https://`, opens it.
  navigate: (href: Href) => open(href, 'navigate'),
  // A new page, even if the stack has it.
  push: (href: Href) => open(href, 'push'),
  // That page instead of the one shown.
  replace: (href: Href) => open(href, 'replace'),
  // Back to that page if the stack has it, or that page instead of the one
  // shown: never a new page on top.
  dismissTo: (href: Href) => open(href, 'dismissTo'),
  back: () => whenReady(() => containerRef.goBack()),
  canGoBack: () => containerRef.isReady() && containerRef.canGoBack(),
  // Pops pages from the stack in focus.
  dismiss: (count: number = 1) =>
    whenReady(() => containerRef.dispatch(StackActions.pop(count))),
  dismissAll: () =>
    whenReady(() => containerRef.dispatch(StackActions.popToTop())),
  canDismiss: () =>
    containerRef.isReady() && (focusedStack()?.index ?? 0) > 0,
  setParams: (params: Params) =>
    whenReady(() => containerRef.setParams(params as never)),
};

export type Router = typeof router;
