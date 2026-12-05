import {
  NavigationContainer,
  type NavigationState,
  type PartialState,
} from '@react-navigation/native';
import {useEffect, useMemo, useState} from 'react';
import {Linking} from 'react-native';

import {hrefOfUrl, matchHref, type MatchedRoute, parseHref} from './href';
import {routeComponent} from './layout';
import {NotFoundPage} from './NotFoundPage';
import {router, runPendingNavigation} from './router';
import {routeTree, type RouteContext} from './routes';
import {Slot} from './Slot';
import {containerRef, notifyStateChange, store} from './store';
import type {Href} from './typedRoutes';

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
  // The app's routes: `require.context('./app', true, /\.[jt]sx?$/)`.
  context: RouteContext;
  // The page to start at.
  initialHref?: string;
  // The app's URL schemes, app.json's `gtk.schemes`, whose URLs lead to its
  // pages: `myapp://notes/1` to `/notes/1`.
  schemes?: readonly string[];
};

const NO_SCHEMES: readonly string[] = [];

// The page of the URL the app launched with, if it has one of `schemes`: null
// for none, and undefined until Linking answers, as React Navigation's
// linking waits for it.
function useInitialLink(schemes: readonly string[]): string | null | undefined {
  const [link, setLink] = useState<string | null | undefined>(
    schemes.length > 0 ? undefined : null,
  );
  useEffect(() => {
    if (schemes.length === 0) {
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
  }, [schemes]);
  return link;
}

// The app, from its directory of routes. It starts at the page of the URL it
// launched with, if it has one of `schemes`, and goes to the page of each
// such URL it is opened with as it runs.
export function RouterRoot({context, initialHref = '/', schemes = NO_SCHEMES}: Props) {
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
  }, [context, initialHref, initialLink]);
  // Once the pages show, after their own effects: the app's first listener,
  // whichever it is, has Linking send the URLs the app was opened with, which
  // then reach every listener of that commit.
  useEffect(() => {
    if (initialLink === undefined || schemes.length === 0) {
      return;
    }
    const subscription = Linking.addEventListener('url', ({url}) => {
      const href = hrefOfUrl(url, schemes);
      if (href != null) {
        router.navigate(href as Href);
      }
    });
    return () => subscription.remove();
  }, [initialLink, schemes]);
  if (routes == null) {
    return null;
  }
  const {Root, state} = routes;
  return (
    <NavigationContainer
      ref={containerRef}
      initialState={state}
      onReady={() => {
        notifyStateChange();
        runPendingNavigation();
      }}
      onStateChange={notifyStateChange}>
      <Root />
    </NavigationContainer>
  );
}
