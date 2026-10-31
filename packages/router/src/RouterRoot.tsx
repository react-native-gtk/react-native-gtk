import {
  NavigationContainer,
  type NavigationState,
  type PartialState,
} from '@react-navigation/native';
import {useMemo} from 'react';

import {matchHref, type MatchedRoute, parseHref} from './href';
import {routeComponent} from './layout';
import {NotFoundPage} from './NotFoundPage';
import {runPendingNavigation} from './router';
import {routeTree, type RouteContext} from './routes';
import {Slot} from './Slot';
import {containerRef, notifyStateChange, store} from './store';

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
};

// The app, from its directory of routes.
export function RouterRoot({context, initialHref = '/'}: Props) {
  const {Root, state} = useMemo(() => {
    const tree = routeTree(context, {layout: Slot, notFound: NotFoundPage});
    const {path, query} = parseHref(initialHref, []);
    const initial = matchHref(tree, path, query);
    store.root = tree;
    store.initial = initial;
    return {
      Root: routeComponent(tree),
      state:
        initial.length > 0 ? initialState(initial, tree.anchor()) : undefined,
    };
  }, [context, initialHref]);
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
