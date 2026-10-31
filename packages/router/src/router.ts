import {
  CommonActions,
  type NavigationState,
  StackActions,
} from '@react-navigation/native';

import {
  matchHref,
  type MatchedRoute,
  parseHref,
  type Params,
  sameNameParams,
} from './href';
import {containerRef, relativeBase, store} from './store';
import type {Href, UntypedHref} from './typedRoutes';

// React Navigation's params that show the rest of the routes, from a route.
export function nestedParams(routes: MatchedRoute[]): object {
  const [route, ...rest] = routes;
  return rest.length === 0
    ? route.params
    : {...route.params, screen: rest[0].name, params: nestedParams(rest)};
}

type Kind = 'navigate' | 'push' | 'replace';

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
    dispatch(CommonActions.navigate(name, params));
  } else if (kind === 'push') {
    dispatch(StackActions.push(name, params));
  } else if (kind === 'replace') {
    dispatch(StackActions.replace(name, params));
  } else {
    // Back to that page if the stack has it, or a new one: another note isn't
    // the note shown.
    let found = state.routes.length - 1;
    while (
      found >= 0 &&
      (state.routes[found].name !== name ||
        !sameNameParams(name, state.routes[found].params, routes[0].params))
    ) {
      found--;
    }
    if (found < 0) {
      dispatch(StackActions.push(name, params));
    } else {
      if (found < state.index) {
        dispatch(StackActions.pop(state.index - found));
      }
      dispatch(CommonActions.navigate(name, params));
    }
  }
}

// Acts in the deepest navigator that already shows the routes' start, where they
// part from what's in focus.
function go(href: UntypedHref, kind: Kind) {
  const {path, query} = parseHref(href, relativeBase());
  const routes = matchHref(store.root!, path, query);
  let state = containerRef.getRootState() as NavigationState;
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

export const router = {
  // To that page: back to it if the stack has it, or pushed if not.
  navigate: (href: Href) => whenReady(() => go(href, 'navigate')),
  // A new page, even if the stack has it.
  push: (href: Href) => whenReady(() => go(href, 'push')),
  // That page instead of the one shown.
  replace: (href: Href) => whenReady(() => go(href, 'replace')),
  back: () => whenReady(() => containerRef.goBack()),
  canGoBack: () => containerRef.isReady() && containerRef.canGoBack(),
  // Pops pages from the stack in focus.
  dismiss: (count: number = 1) =>
    whenReady(() => containerRef.dispatch(StackActions.pop(count))),
  dismissAll: () =>
    whenReady(() => containerRef.dispatch(StackActions.popToTop())),
  setParams: (params: Params) =>
    whenReady(() => containerRef.setParams(params as never)),
};

export type Router = typeof router;
