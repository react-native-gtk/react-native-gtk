import {NavigationRouteContext} from '@react-navigation/native';
import {useContext, useMemo, useSyncExternalStore} from 'react';

import {type Params} from './href';
import {router} from './router';
import {
  currentPath,
  focusedRoutes,
  routeParams,
  subscribe,
} from './store';

export function useRouter() {
  return router;
}

// The params of the route this is rendered in: from its path, and its href's
// query.
export function useLocalSearchParams<T extends Params = Params>(): T {
  const route = useContext(NavigationRouteContext);
  return useMemo(() => routeParams(route?.params) as T, [route?.params]);
}

// A value of what's in focus, kept as JSON so that it changes only when it does.
function useFocused<T>(read: () => T): T {
  const json = useSyncExternalStore(subscribe, () => JSON.stringify(read()));
  return useMemo(() => JSON.parse(json), [json]);
}

// The params of the route in focus, wherever this is rendered.
export function useGlobalSearchParams<T extends Params = Params>(): T {
  return useFocused(() => (focusedRoutes().at(-1)?.params ?? {}) as T);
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
