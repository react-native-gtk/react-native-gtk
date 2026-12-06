import {NavigationRouteContext} from '@react-navigation/native';
import {useContext, useMemo, useSyncExternalStore} from 'react';

import {type Router, router, routerOf} from './router';
import {routeParams, type RouterStore, RouterStoreContext} from './store';
import type {ParamsOf, RouteName, SearchParams} from './typedRoutes';

function useStore(): RouterStore {
  const store = useContext(RouterStoreContext);
  if (store == null) {
    throw new Error("The router's hooks work in a RouterRoot's routes");
  }
  return store;
}

/**
 * The router of the window the component is rendered in, to navigate in it.
 * Outside the routes, it's {@link router}, which acts on the active window.
 *
 * @example
 * ```tsx
 * const router = useRouter();
 * <Button title="Edit" onPress={() => router.push(`/notes/${id}/edit`)} />
 * ```
 */
export function useRouter(): Router {
  const store = useContext(RouterStoreContext);
  return store != null ? routerOf(store) : router;
}

/**
 * The params of the route the component is rendered in: its dynamic segments,
 * and its href's query. Each is a string, or an array of them for a catch-all
 * segment or a repeated query param. They stay those of its own route when
 * another page is in focus, so a page in a stack keeps its own.
 *
 * @param T The route, such as `'/notes/[id]'`, which types its params with
 * [typed routes](/guides/routing/#typed-routes), or the params' own type.
 * @example
 * ```tsx
 * // app/notes/[id].tsx
 * export default function Note() {
 *   const {id} = useLocalSearchParams<'/notes/[id]'>();
 *   return <Text>Note {id}</Text>;
 * }
 * ```
 */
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

/**
 * The params of the route in focus in the component's window, wherever it's
 * rendered in it, such as in a layout. They change as the window navigates;
 * {@link useLocalSearchParams} gives those of the component's own route.
 *
 * @param T The route, such as `'/notes/[id]'`, or the params' own type.
 */
export function useGlobalSearchParams<
  T extends RouteName | SearchParams = SearchParams,
>(): ParamsOf<T> {
  return useFocused(store => store.searchParams() as ParamsOf<T>);
}

/**
 * The path in focus in the component's window, such as `/notes/1`: without
 * groups or the query.
 */
export function usePathname(): string {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, () => store.pathname());
}

/**
 * The path of the files in focus in the component's window, with groups and
 * dynamic segments as their files name them: `['(tabs)', 'notes', '[id]']`
 * for `/notes/1`.
 */
export function useSegments(): string[] {
  return useFocused(store => store.segments());
}
