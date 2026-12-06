import {useWindowState} from '@react-native-gtk/gtk/components';
import {
  NavigationContainer,
  type NavigationState,
  type PartialState,
} from '@react-navigation/native';
import {useContext, useEffect, useMemo, useState} from 'react';
import {Linking, RootTagContext} from 'react-native';

import {hrefOfUrl, matchHref, type MatchedRoute, parseHref} from './href';
import {routeComponent} from './layout';
import {NotFoundPage} from './NotFoundPage';
import {routerOf} from './router';
import {routeTree, type RouteContext} from './routes';
import {Slot} from './Slot';
import {RouterStore, RouterStoreContext} from './store';
import type {Href} from './typedRoutes';
import {activateStore, addStore, currentStore, removeStore, takesLaunchUrl} from './windows';

// The state that shows the routes, with the anchor of a layout below its screen.
function initialState(
  routes: MatchedRoute[],
  anchor: string | undefined,
): PartialState<NavigationState> {
  const [route, ...rest] = routes;
  const shown = {
    name: route.name,
    params: route.params,
    state: rest.length > 0 ? initialState(rest, route.anchor) : undefined,
  };
  return anchor != null && anchor !== route.name
    ? {index: 1, routes: [{name: anchor}, shown]}
    : {routes: [shown]};
}

type Props = {
  /** The app's routes: `require.context('./app', true, /\.[jt]sx?$/)`. */
  context: RouteContext;
  /**
   * The page to start at. The first window to show the routes starts at the
   * URL the app launched with instead, if it has one of `schemes`.
   */
  initialHref?: string;
  /**
   * The key the app registered this component under with `AppRegistry`,
   * which the windows {@link router.openWindow} opens show, with their page
   * as `initialHref`. Without it, the router opens no windows.
   */
  appKey?: string;
  /**
   * The app's URL schemes, `app.json`'s `gtk.schemes`, whose URLs lead to its
   * pages: `myapp://notes/1` to `/notes/1`.
   *
   * @default []
   */
  schemes?: readonly string[];
};

const NO_SCHEMES: readonly string[] = [];

// The page of the URL the app launched with, if it has one of `schemes`, for
// the first window to show the routes: null for none, and undefined until
// Linking answers, as React Navigation's linking waits for it.
function useInitialLink(schemes: readonly string[]): string | null | undefined {
  const rootTag = useContext(RootTagContext) as unknown as number;
  const [startsAtLaunchUrl] = useState(() => takesLaunchUrl(rootTag));
  const takesLink = startsAtLaunchUrl && schemes.length > 0;
  const [link, setLink] = useState<string | null | undefined>(takesLink ? undefined : null);
  useEffect(() => {
    if (!takesLink) {
      return;
    }
    let current = true;
    Linking.getInitialURL().then(
      url => current && setLink(url != null ? hrefOfUrl(url, schemes) : null),
      () => current && setLink(null),
    );
    return () => {
      current = false;
    };
  }, [schemes, takesLink]);
  return link;
}

/**
 * A window's routes, from the app's directory of them, with a router of its
 * own. The router's entry, which an app's `package.json` names as its
 * `main`, renders it in each of the app's windows, so an app renders it
 * itself only without that entry, such as in a test.
 *
 * The active window goes to the page of each URL of `schemes` the app is
 * opened with as it runs.
 *
 * @example
 * ```tsx
 * AppRegistry.registerComponent('Notes', () => ({initialHref}) => (
 *   <RouterRoot
 *     context={require.context('./app', true, /\.[jt]sx?$/)}
 *     appKey="Notes"
 *     initialHref={initialHref}
 *   />
 * ));
 * ```
 */
export function RouterRoot({context, initialHref = '/', appKey, schemes = NO_SCHEMES}: Props) {
  const [store] = useState(() => new RouterStore(appKey ?? null, schemes));
  const {active} = useWindowState();
  useEffect(() => {
    addStore(store);
    return () => removeStore(store);
  }, [store]);
  useEffect(() => {
    if (active) {
      activateStore(store);
    }
  }, [active, store]);
  const initialLink = useInitialLink(schemes);
  const routes = useMemo(() => {
    if (initialLink === undefined) {
      return null;
    }
    const startHref = initialLink ?? initialHref;
    const tree = routeTree(context, {layout: Slot, notFound: NotFoundPage});
    const {path, query} = parseHref(startHref, []);
    const initial = matchHref(tree, path, query);
    store.root = tree;
    store.initial = initial;
    return {
      Root: routeComponent(tree),
      state: initial.length > 0 ? initialState(initial, tree.anchor()) : undefined,
    };
  }, [context, initialHref, initialLink, store]);
  // Once the pages show, after their own effects: the app's first listener,
  // whichever it is, has Linking send the URLs the app was opened with, which
  // then reach every listener of that commit.
  useEffect(() => {
    if (initialLink === undefined || schemes.length === 0) {
      return;
    }
    const subscription = Linking.addEventListener('url', ({url}) => {
      const href = hrefOfUrl(url, schemes);
      if (href != null && currentStore() === store) {
        routerOf(store).navigate(href as Href);
      }
    });
    return () => subscription.remove();
  }, [initialLink, schemes, store]);
  if (routes == null) {
    return null;
  }
  const {Root, state} = routes;
  return (
    <RouterStoreContext.Provider value={store}>
      <NavigationContainer
        ref={store.containerRef}
        initialState={state}
        onReady={() => {
          store.notifyStateChange();
          store.runPendingNavigation();
        }}
        onStateChange={store.notifyStateChange}>
        <Root />
      </NavigationContainer>
    </RouterStoreContext.Provider>
  );
}
