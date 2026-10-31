---
title: Routing
description: Each file in app/ is a route, with Expo Router's conventions, on libadwaita's navigators.
---

`@react-native-gtk/router` makes each file in the app's `app/` directory a route, with
[Expo Router](https://docs.expo.dev/router/introduction/)'s conventions and API, on
[the Adwaita navigators](/guides/navigation/). New apps use it. It doesn't depend on Expo.

```text
app/
  _layout.tsx         The root layout: a Stack
  (tabs)/
    _layout.tsx       Tabs, adding nothing to the path
    index.tsx         /
    settings.tsx      /settings
  notes/
    [id].tsx          /notes/1, with {id: '1'}
  docs/
    [...path].tsx     /docs/a/b, with {path: ['a', 'b']}
  +not-found.tsx      What matches nothing
```

## Files

| File | |
| --- | --- |
| `index` | The directory's own path. |
| `[id]` | One segment of the path, as a param. |
| `[...path]` | One or more segments, as an array. |
| `(group)` | A directory that adds nothing to the path, to give pages a layout. |
| `_layout` | The directory's layout: a navigator, whose screens are the files around it. A directory without one adds to its files' names in the layout above, such as `notes/[id]`. |
| `+not-found` | What matches nothing below this directory. Without one, the router shows its own page. |

Static segments win over dynamic ones, and those over catch-alls. Each file exports its component
as its default. Don't name a segment `screen` or `params` in a directory with a layout: React
Navigation uses those names to show nested screens.

## Layouts

A `_layout` renders `Stack`, `Tabs`, `Sidebar`, or `Slot`, which shows the screen in focus inside
what the layout renders itself. A root without a `_layout` uses a `Slot`.

```tsx
import {Stack} from '@react-native-gtk/router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{headerShown: false}} />
      <Stack.Screen name="notes/[id]" options={{title: 'Note'}} />
    </Stack>
  );
}
```

The navigators take the [options of the Adwaita navigators](/guides/navigation/). A layout's
`Stack.Screen`s come first, in their order, then the directory's other files: the index, then static
names, then dynamic ones. A page can set its own options, as what it shows decides, with a
`Stack.Screen` without a `name`:

```tsx
export default function Note() {
  const {id} = useLocalSearchParams<{id: string}>();
  return (
    <>
      <Stack.Screen options={{title: `Note ${id}`}} />
      <NoteContent id={id} />
    </>
  );
}
```

`Tabs` and `Sidebar` list all their screens but `+not-found`. Give a page only navigating leads to
`tabBarHidden` or `sidebarHidden`: it's listed only while in focus.

To use another navigator in a layout, pass React Navigation's to `withLayoutContext`.

## Navigating

```tsx
import {Link, Redirect, router, useRouter} from '@react-native-gtk/router';

<Link href="/notes/1">Open</Link>
<Link href={{pathname: '/notes/[id]', params: {id: 1, tag: 'work'}}} push>Open</Link>
<Link href="/settings" asChild><Button title="Settings" /></Link>
<Redirect href="/login" />
```

An href is absolute or relative to the page in focus (`./other`, `../other`), and what isn't in the
path becomes query params. `Link` shows its children as text, or with `asChild` gives its press to
its one child. `Redirect` replaces its page as soon as it's focused.

`router`, which `useRouter` also returns, works from anywhere:

| Method | |
| --- | --- |
| `navigate(href)` | To that page: back to it if the stack has it, or a new one if not, as `Link` does. |
| `push(href)` | A new page, even if the stack has it. |
| `replace(href)` | That page instead of the one shown. |
| `back()`, `canGoBack()` | Back, by the navigators' own rules, and whether there's anywhere to go. |
| `dismiss(count)`, `dismissAll()` | Pops pages from the stack in focus. |
| `setParams(params)` | Changes the page's params. |

## Hooks

| Hook | |
| --- | --- |
| `useLocalSearchParams()` | The params of the route it's rendered in, from its path and query. Values are strings, or arrays of them. |
| `useGlobalSearchParams()` | The params of the route in focus, wherever it's rendered. |
| `usePathname()` | The path in focus, without groups or the query. |
| `useSegments()` | The files' path in focus, such as `['(tabs)', 'settings']`. |
| `useRouter()` | `router`. |

`useFocusEffect`, `useIsFocused`, `useNavigation` and `usePreventRemove` are React Navigation's.

## Typed routes

A wrong href is a type error:

```tsx
<Link href="/settings" />                         // A route.
router.push('/notes/1?tag=work');                 // A route, with a query.
router.push({pathname: '/notes/[id]', params: {id: 1}});

router.push('/setting');                          // Error: no such route.
router.push({pathname: '/notes/[id]'});           // Error: it needs its id.

const {id} = useLocalSearchParams<'/notes/[id]'>();    // id: string
const {path} = useLocalSearchParams<'/docs/[...path]'>(); // path: string[]
```

The router generates the types from `app/`, in `.react-native-gtk/routes.d.ts`, which isn't
committed: while Metro runs, as `withRouter` watches the directory, and on `npm run typecheck`,
which runs `generate-route-types` first. Without that file, any href type-checks.

A dynamic segment is any text to the type checker, so `/notes/1/2` type-checks though it's no route,
and so does a relative href, as those depend on the page they're used from. Both lead to the
`+not-found` page if they match nothing.

## Adding it to an app

Add `@react-native-gtk/router`, with `@react-native-gtk/adwaita-navigation`, its peers, and
`@react-navigation/native`, to the app's dependencies. Let Metro find the routes, and run them from
the entry point:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native/metro-config');
const {withRouter} = require('@react-native-gtk/router/metro');

module.exports = withRouter(getDefaultConfig(__dirname));
```

Add `.react-native-gtk/*.d.ts` to `include` in `tsconfig.json`, and `.react-native-gtk/` to
`.gitignore`, and run `generate-route-types` before type-checking.

```js
// index.js
import {RouterRoot} from '@react-native-gtk/router';
import {AppRegistry} from 'react-native';
import {name as appName} from './app.json';

const context = require.context('./app', true, /\.[jt]sx?$/);

AppRegistry.registerComponent(appName, () => () => (
  <RouterRoot context={context} />
));
```

`RouterRoot`'s `initialHref` starts the app at another page.
