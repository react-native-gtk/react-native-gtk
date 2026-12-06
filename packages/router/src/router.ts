import {
  AppWindow,
  type AppWindowHandle,
  type AppWindowOptions,
} from '@react-native-gtk/gtk/components';
import {CommonActions, type NavigationState, StackActions} from '@react-navigation/native';
import {Linking} from 'react-native';

import {
  hrefOfPath,
  hrefOfUrl,
  isExternalHref,
  matchHref,
  type MatchedRoute,
  parseHref,
  type Params,
  sameNameParams,
} from './href';
import type {RouterStore} from './store';
import {currentStore, withCurrentStore} from './windows';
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
      routes: state.routes.map((route, i) => (i === index ? {...route, params} : route)),
      history: [...history, {type: 'route', key: target}],
    } as never),
  );
}

// The page's index in a stack: the last with that route and its params.
function indexInStack(state: NavigationState, route: MatchedRoute) {
  for (let index = state.routes.length - 1; index >= 0; index--) {
    const other = state.routes[index];
    if (other.name === route.name && sameNameParams(route.name, other.params, route.params)) {
      return index;
    }
  }
  return -1;
}

function dispatchTo(
  store: RouterStore,
  state: NavigationState,
  routes: MatchedRoute[],
  kind: Kind,
) {
  const {name} = routes[0];
  const params = nestedParams(routes);
  const dispatch = (action: object) =>
    store.containerRef.dispatch({...action, target: state.key} as never);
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
      kind === 'dismissTo' ? StackActions.replace(name, params) : StackActions.push(name, params),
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
function go(store: RouterStore, href: UntypedHref, kind: Kind) {
  const {path, query} = parseHref(href, store.relativeBase());
  // Where the app is, as the routes' names have it, to stay in its group.
  const focused = store.focusedRoutes().flatMap(route => route.name.split('/'));
  let routes = matchHref(store.root!, path, query, focused);
  let state = store.containerRef.getRootState() as NavigationState;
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
  dispatchTo(store, state, routes.slice(depth), kind);
}

/**
 * What {@link router.openWindow} opens a window with, besides its page: its
 * title and size.
 */
export type WindowOptions = Omit<AppWindowOptions, 'initialProps'>;

// The deepest stack in focus, if any.
function focusedStack(store: RouterStore) {
  let state = store.containerRef.getRootState() as NavigationState | undefined;
  let stack: NavigationState | null = null;
  while (state != null) {
    if (state.type === 'stack') {
      stack = state;
    }
    state = state.routes[state.index].state as NavigationState | undefined;
  }
  return stack;
}

// The router of the window `store` is in.
function createRouter(store: RouterStore) {
  // A URL of one of the app's schemes is its page, which stays in this window.
  const pageOf = (href: Href): UntypedHref =>
    (typeof href === 'string' && hrefOfUrl(href, store.schemes)) || (href as UntypedHref);
  const open = (href: Href, kind: Kind) => {
    const page = pageOf(href);
    if (isExternalHref(page)) {
      Linking.openURL(typeof page === 'string' ? page : page.pathname);
    } else {
      store.whenReady(() => go(store, page, kind));
    }
  };
  const {containerRef} = store;
  return {
    /**
     * Goes to a page: back to it if the stack has it, or a new one if not,
     * as {@link Link} does. In tabs or a sidebar, it shows that screen. An
     * href to another app, such as `https://` or `mailto:`, opens it.
     *
     * @param href The page, absolute or relative to the page in focus.
     */
    navigate: (href: Href) => open(href, 'navigate'),
    /**
     * Opens a page on top of the stack, even if the stack has it.
     *
     * @param href The page.
     */
    push: (href: Href) => open(href, 'push'),
    /**
     * Shows a page instead of the one shown, which leaves the history.
     *
     * @param href The page.
     */
    replace: (href: Href) => open(href, 'replace'),
    /**
     * Goes back to a page if the stack has it, or shows it instead of the
     * one shown: never a new page on top.
     *
     * @param href The page.
     */
    dismissTo: (href: Href) => open(href, 'dismissTo'),
    /** Goes back, by the navigators' own rules, as the back button does. */
    back: () => store.whenReady(() => containerRef.goBack()),
    /** Whether there's anywhere to go back to. */
    canGoBack: () => containerRef.isReady() && containerRef.canGoBack(),
    /**
     * Pops pages from the stack in focus.
     *
     * @param count How many.
     */
    dismiss: (count: number = 1) =>
      store.whenReady(() => containerRef.dispatch(StackActions.pop(count))),
    /** Pops every page from the stack in focus but its first. */
    dismissAll: () => store.whenReady(() => containerRef.dispatch(StackActions.popToTop())),
    /** Whether the stack in focus has pages to pop. */
    canDismiss: () => containerRef.isReady() && (focusedStack(store)?.index ?? 0) > 0,
    /**
     * Changes the params of the page in focus, which its hooks then give.
     *
     * @param params The params to change, by name.
     */
    setParams: (params: Params) => store.whenReady(() => containerRef.setParams(params as never)),
    /**
     * Opens a window of the app at a page, with a history of its own, as
     * "Open in New Window" does.
     *
     * @param href The page, relative to the page in focus if it's relative.
     * @param options The window's title and size.
     * @returns The window, once it opens.
     */
    openWindow: async (href: Href, options: WindowOptions = {}): Promise<AppWindowHandle> => {
      if (store.appKey == null) {
        throw new Error("openWindow needs RouterRoot's appKey, which the router's entry gives");
      }
      const {path, query} = parseHref(pageOf(href), store.relativeBase());
      return AppWindow.open(store.appKey, {
        ...options,
        initialProps: {initialHref: hrefOfPath(path, query)},
      });
    },
  };
}

/** A router: {@link router}, and what {@link useRouter} gives. */
export type Router = ReturnType<typeof createRouter>;

const routers = new WeakMap<RouterStore, Router>();

export function routerOf(store: RouterStore): Router {
  let router = routers.get(store);
  if (router == null) {
    router = createRouter(store);
    routers.set(store, router);
  }
  return router;
}

/**
 * The router of the active window: the one with the focus, or that last had
 * it. It works from anywhere, such as an action or a shortcut outside the
 * routes. A component navigates in its own window with {@link useRouter}. In
 * an app with one window, they're the same.
 *
 * Navigating before the routes first render waits for them.
 *
 * @example
 * ```tsx
 * import {router} from '@react-native-gtk/router';
 *
 * router.push('/notes/1');
 * router.push({pathname: '/notes/[id]', params: {id: 1}});
 * router.openWindow('/notes/1', {title: 'Groceries'});
 * ```
 */
export const router: Router = {
  navigate: href => withCurrentStore(store => routerOf(store).navigate(href)),
  push: href => withCurrentStore(store => routerOf(store).push(href)),
  replace: href => withCurrentStore(store => routerOf(store).replace(href)),
  dismissTo: href => withCurrentStore(store => routerOf(store).dismissTo(href)),
  back: () => withCurrentStore(store => routerOf(store).back()),
  canGoBack: () => current()?.canGoBack() ?? false,
  dismiss: count => withCurrentStore(store => routerOf(store).dismiss(count)),
  dismissAll: () => withCurrentStore(store => routerOf(store).dismissAll()),
  canDismiss: () => current()?.canDismiss() ?? false,
  setParams: params => withCurrentStore(store => routerOf(store).setParams(params)),
  openWindow: (href, options) =>
    new Promise(resolve =>
      withCurrentStore(store => resolve(routerOf(store).openWindow(href, options))),
    ),
};

function current() {
  const store = currentStore();
  return store != null ? routerOf(store) : null;
}
