// `pnpm typecheck` checks this file against the types generated from app/: a
// line after @ts-expect-error that type-checks fails it.
import {
  Link,
  Redirect,
  router,
  Stack,
  useGlobalSearchParams,
  useLocalSearchParams,
} from '@react-native-gtk/router';

// Hrefs of the app's routes.
router.push('/');
router.push('/settings');
router.push('/notes/1');
router.push('/docs/a/b');
router.push('/settings?tag=a');
router.push('/settings#section');
router.push('/notes/1?tag=a');
// With a group, and relative to the page.
router.push('/(tabs)/settings');
router.navigate('./other');
router.replace('../other');
// To other apps.
router.push('https://example.org/x');
router.push('mailto:a@example.org');
router.dismissTo('/settings');
// A shared group's routes, by either group, and a layout without an index.
router.push('/shared');
router.push('/(left)/shared');
router.push('/(right)/shared');
router.push('/account');
router.push('/account/profile');
// As objects, with params in the path and the query.
router.push({pathname: '/settings'});
router.push({pathname: '/settings', params: {tag: 'a'}});
router.push({pathname: '/notes/[id]', params: {id: 1}});
router.push({pathname: '/notes/[id]', params: {id: '1', tag: 'a'}});
router.push({pathname: '/docs/[...path]', params: {path: ['a', 'b']}});
router.push({pathname: './other', params: {tag: 'a'}});

export const links = (
  <>
    <Link href="/settings">Settings</Link>
    <Link href={{pathname: '/notes/[id]', params: {id: 1}}} push>
      Note
    </Link>
    <Redirect href="/notes/1" />
    {/* @ts-expect-error No such route. */}
    <Link href="/setting">Settings</Link>
    {/* @ts-expect-error No such route. */}
    <Redirect href="/nope" />
  </>
);

// @ts-expect-error No such route.
router.push('/setting');
// @ts-expect-error No such group.
router.push('/(middle)/shared');
// @ts-expect-error Another platform's file.
router.push('/phone');
// @ts-expect-error No such route.
router.dismissTo('/nope');
// @ts-expect-error No such route, though one starts the same.
router.push('/settings/more');
// @ts-expect-error No such route.
router.push('/notse/1');
// @ts-expect-error Relative hrefs start with ./ or ../.
router.push('settings');
// @ts-expect-error No such route.
router.navigate('/nope');
// @ts-expect-error No such route.
router.replace('/nope?tag=a');
// @ts-expect-error No such route.
router.push({pathname: '/nope'});
// @ts-expect-error The route needs its param.
router.push({pathname: '/notes/[id]'});
// @ts-expect-error The route needs its param.
router.push({pathname: '/notes/[id]', params: {tag: 'a'}});
// @ts-expect-error A catch-all takes an array.
router.push({pathname: '/docs/[...path]', params: {path: 'a'}});
// @ts-expect-error A route's path isn't given as an object's pathname.
router.push({pathname: '/notes/1'});
// @ts-expect-error A layout's _layout isn't a route, nor is +not-found.
router.push('/+not-found');

export function useParams() {
  const {id} = useLocalSearchParams<'/notes/[id]'>();
  const text: string = id;
  // @ts-expect-error A dynamic segment's param is one string.
  const list: string[] = id;

  const {path} = useLocalSearchParams<'/docs/[...path]'>();
  const parts: string[] = path;
  // @ts-expect-error A catch-all's param is an array.
  const part: string = path;

  // A query's params are either.
  const {tag} = useGlobalSearchParams<'/notes/[id]'>();
  const query: string | string[] = tag;

  // Params given by hand, and none given.
  const {name} = useLocalSearchParams<{name: string}>();
  const named: string = name;
  const any: string | string[] | undefined = useLocalSearchParams().anything;

  // @ts-expect-error No such route.
  useLocalSearchParams<'/nope'>();

  return {text, list, parts, part, query, named, any};
}

// A layout's screens take the navigator's own props, but their components.
export function Layout() {
  return (
    <Stack screenOptions={{headerShown: false}}>
      <Stack.Screen name="settings" options={{title: 'Settings'}} listeners={{focus: () => {}}} />
      <Stack.Screen name="index" options={({route}) => ({title: route.name})} />
      {/* @ts-expect-error No such option. */}
      <Stack.Screen name="notes/[id]" options={{titel: 'Note'}} />
      {/* @ts-expect-error Its file is its component. */}
      <Stack.Screen name="docs/[...path]" component={() => null} />
    </Stack>
  );
}
