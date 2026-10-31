import {NavigationRouteContext} from '@react-navigation/native';
import {useContext, useMemo, useSyncExternalStore} from 'react';

import {router} from './router';
import {
  currentPath,
  focusedRoutes,
  routeParams,
  subscribe,
} from './store';
import type {ParamsOf, RouteName, SearchParams} from './typedRoutes';

export function useRouter() {
  return router;
}

// The params of the route this is rendered in: from its path, and its href's
// query. Give it the route, such as `/notes/[id]`, or the params' type.
export function useLocalSearchParams<
  T extends RouteName | SearchParams = SearchParams,
>(): ParamsOf<T> {
  const route = useContext(NavigationRouteContext);
  return useMemo(
    () => routeParams(route?.params) as ParamsOf<T>,
    [route?.params],
  );
}

// A value of what's in focus, kept as JSON so that it changes only when it does.
function useFocused<T>(read: () => T): T {
  const json = useSyncExternalStore(subscribe, () => JSON.stringify(read()));
  return useMemo(() => JSON.parse(json), [json]);
}

// The params of the route in focus, wherever this is rendered.
export function useGlobalSearchParams<
  T extends RouteName | SearchParams = SearchParams,
>(): ParamsOf<T> {
  return useFocused(() => (focusedRoutes().at(-1)?.params ?? {}) as ParamsOf<T>);
}

// The path in focus, without groups or the query.
export function usePathname(): string {
  return useSyncExternalStore(
    subscribe,
    () => `/${currentPath().map(encodeURIComponent).join('/')}`,
  );
}

// The files' path in focus, with groups and dynamic segments as they're named.
export function useSegments(): string[] {
  return useFocused(() =>
    focusedRoutes()
      .flatMap(route => route.name.split('/'))
      .filter(segment => segment !== 'index'),
  );
}
