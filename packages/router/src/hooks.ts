import {NavigationRouteContext} from '@react-navigation/native';
import {useContext, useMemo, useSyncExternalStore} from 'react';

import {router, routerOf} from './router';
import {routeParams, type RouterStore, RouterStoreContext} from './store';
import type {ParamsOf, RouteName, SearchParams} from './typedRoutes';

function useStore(): RouterStore {
  const store = useContext(RouterStoreContext);
  if (store == null) {
    throw new Error("The router's hooks work in a RouterRoot's routes");
  }
  return store;
}

// The router of the window this is rendered in, or the active window's
// outside the routes.
export function useRouter() {
  const store = useContext(RouterStoreContext);
  return store != null ? routerOf(store) : router;
}

// The params of the route this is rendered in: from its path, and its href's
// query. Give it the route, such as `/notes/[id]`, or the params' type.
export function useLocalSearchParams<
  T extends RouteName | SearchParams = SearchParams,
>(): ParamsOf<T> {
  const route = useContext(NavigationRouteContext);
  return useMemo(() => routeParams(route?.params) as ParamsOf<T>, [route?.params]);
}

// A value of what's in this window's focus, kept as JSON so that it changes
// only when it does.
function useFocused<T>(read: (store: RouterStore) => T): T {
  const store = useStore();
  const json = useSyncExternalStore(store.subscribe, () => JSON.stringify(read(store)));
  return useMemo(() => JSON.parse(json), [json]);
}

// The params of the route in focus in this window, wherever this is rendered
// in it.
export function useGlobalSearchParams<
  T extends RouteName | SearchParams = SearchParams,
>(): ParamsOf<T> {
  return useFocused(store => (store.focusedRoutes().at(-1)?.params ?? {}) as ParamsOf<T>);
}

// The path in focus in this window, without groups or the query.
export function usePathname(): string {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, () => `/${store.currentPath().join('/')}`);
}

// The files' path in focus in this window, with groups and dynamic segments as
// they're named.
export function useSegments(): string[] {
  return useFocused(store =>
    store
      .focusedRoutes()
      .flatMap(route => route.name.split('/'))
      .filter(segment => segment !== 'index'),
  );
}
