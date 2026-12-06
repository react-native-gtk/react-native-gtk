---
title: Routing
description: Each file in app/ is a route, with Expo Router's conventions, on libadwaita's navigators.
---

`@react-native-gtk/router` makes each file in the app's `app/` directory a route, with
[Expo Router](https://docs.expo.dev/router/introduction/)'s conventions and API, on
[the Adwaita navigators](/guides/navigation/). New apps use it. It doesn't depend on Expo. As in
Expo Router, an app with a `src/app/` directory has its routes there instead, and needs no config
for it.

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
| `(group)` | A directory that adds nothing to the path, to give pages a layout. `(a,b)` is both groups, with the same files. |
| `page.gtk.tsx` | The file for this platform, over `page.tsx`. `.ios`, `.android`, `.web` and `.native` files are left out, for an app shared with other platforms. |
| `_layout` | The directory's layout: a navigator, whose screens are the files around it. A directory without one adds to its files' names in the layout above, such as `notes/[id]`. |
| `+not-found` | What matches nothing below this directory, with it in the `not-found` param. Without one, the router shows its own: a status page with the path. |

Static segments win over dynamic ones, and those over catch-alls. Among routes that match equally,
as the same page in two groups, an href stays in the group the app is in, unless it names one, as
`/(two)/post`. A directory with a layout but no index shows its navigator's first screen, and so does
a root without one. Two files of one route are an error. Each file exports its component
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
`Stack.Screen` without a `name`, whose `options` may also be a function of the page's `route`,
`navigation` and `theme`, as a layout's:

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

A `Sidebar` with [a sidebar of the app's own](/guides/navigation/#a-sidebar-of-the-apps-own),
such as a list of chats, lists none of them: its `sidebarContent` navigates to the pages with
`router`, and navigating shows them, on a narrow window too.

```tsx
export default function ChatsLayout() {
  return (
    <Sidebar
      sidebarTitle="Chats"
      sidebarContent={({collapsed}) => (
        <ChatList
          selectable={!collapsed}
          onOpen={chat => router.navigate(`/chats/${chat.id}`)}
        />
      )}
    />
  );
}
```

To use another navigator in a layout, pass React Navigation's to `withLayoutContext`.

A layout's anchor is the screen a stack keeps below any other, so that going back from a page opened
directly leads to it:

```tsx
export const unstable_settings = {anchor: 'index'};
```

## Navigating

```tsx
import {Link, Redirect, router, useRouter} from '@react-native-gtk/router';

<Link href="/notes/1">Open</Link>
<Link href={{pathname: '/notes/[id]', params: {id: 1, tag: 'work'}}} push>Open</Link>
<Link href="/settings" asChild><Button title="Settings" /></Link>
<Redirect href="/login" />
```

An href is absolute or relative to the directory of the file in focus (`./other`, `../other`), and
what isn't in the path becomes query params. An href to another app (`https://`, `mailto:`) opens it,
through [`Linking`](https://reactnative.dev/docs/linking). `Link` shows its children as text, or with `asChild` gives its press to
its one child. `Redirect` replaces its page as soon as it's focused.

`useRouter()` gives the router of the window the component is in, and `router`, which works from
anywhere, acts on the active window ([Windows](#windows)): in an app with one window, they're the
same.

| Method | |
| --- | --- |
| `navigate(href)` | To that page: back to it if the stack has it, or a new one if not, as `Link` does. |
| `push(href)` | A new page, even if the stack has it. |
| `replace(href)` | That page instead of the one shown, which leaves the history. |
| `dismissTo(href)` | Back to that page if the stack has it, or `replace`: never a new page on top. |
| `back()`, `canGoBack()` | Back, by the navigators' own rules, and whether there's anywhere to go. |
| `dismiss(count)`, `dismissAll()`, `canDismiss()` | Pops pages from the stack in focus, and whether it has any to pop. |
| `setParams(params)` | Changes the page's params. |
| `openWindow(href, {title, width, height})` | Opens a window of the app at that page, and resolves with it once it opens. |

## Errors

What a page throws while rendering shows in its place, under its header, so the back button still
works: the page's `ErrorBoundary` export, or else its nearest layout's, or else the router's own
page, with the error and a "Try Again" button. `retry` renders the page again. React still reports
the error, so development shows it.

```tsx
import {StatusPage} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import type {ErrorBoundaryProps} from '@react-native-gtk/router';

export function ErrorBoundary({error, retry}: ErrorBoundaryProps) {
  return (
    <StatusPage title="Couldn't Load the Note" description={error.message}>
      <Button title="Try Again" shape="pill" onPress={retry} />
    </StatusPage>
  );
}
```

A layout's `ErrorBoundary` also shows for what the layout itself throws, in its place.

## URLs

A URL of one of the app's schemes, `app.json`'s `gtk.schemes`, leads to the page of its path, as
in Expo Router: `myapp://notes/1` and `myapp:notes/1` to `/notes/1`, with its query as params.

```json
// app.json
{
  "name": "Notes",
  "gtk": {"applicationId": "org.example.Notes", "schemes": ["myapp"]}
}
```

The app's launcher declares the scheme, so the desktop opens its links with the app. Launched
with one, the app's first window starts at its page, and as it runs, the active window goes to the
page of each it's opened with, as `navigate` does. In the app, such a URL is an href to its page:
`router.push('myapp://notes/1')` pushes `/notes/1` in its own window. Other URLs, such as the files it's opened with, are the app's to
handle, through [`Linking`](/reference/components/#linking).

## Hooks

| Hook | |
| --- | --- |
| `useLocalSearchParams()` | The params of the route it's rendered in, from its path and query. Values are strings, or arrays of them. |
| `useGlobalSearchParams()` | The params of the route in focus in its window, wherever it's rendered. |
| `usePathname()` | The path in focus in its window, without groups or the query. |
| `useSegments()` | The files' path in focus in its window, such as `['(tabs)', 'settings']`. |
| `useRouter()` | Its window's router. |

`useFocusEffect`, `useIsFocused`, `useNavigation` and `usePreventRemove` are React Navigation's.

## Windows

Each of the app's windows shows the routes, from the root layout, with a history of its own, as
GNOME's apps open a document or a conversation in a window of its own. `openWindow` opens one at a
page, from a menu item or a shortcut, as "Open in New Window" does; a relative href is relative to
the page it's opened from:

```tsx
<ContextMenu items={[{label: 'Open in New Window', onPress: () => router.openWindow(`/notes/${id}`)}]}>
```

The hooks and `useRouter()` belong to the window they're rendered in, and `Link` navigates in its
own. `router`, which has no window, acts on the active one: the window with the focus, or the one
that last had it. A [new window](/reference/components/#appwindow) GNOME Shell opens, with
`gtk.newWindow`, starts at the first page, `/`, rather than at the URL the app launched with.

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

The router generates the types from the routes' directory, in `.react-native-gtk/routes.d.ts`, which isn't
committed: while Metro runs, as `withRouter` watches the directory, and on `npm run typecheck`,
which runs `generate-route-types` first. Without that file, any href type-checks. It takes the
files as the router does, so it fails as the app would, on two files of one route.

A dynamic segment is any text to the type checker, so `/notes/1/2` type-checks though it's no route,
and so does a relative href, as those depend on the page they're used from. Both lead to the
`+not-found` page if they match nothing.

## Coming from Expo Router

The conventions and the API are Expo Router's, tested against its cases, with these differences:

- `./other` in an `index` file is the file beside it, as in any other file, so there's no
  `relativeToDirectory`.
- A layout's anchor always applies, so there's no `withAnchor`.
- Navigating before the first render waits for it, rather than throwing.
- A layout or root without an index shows its first screen, rather than `+not-found`.
- `navigate` goes back to a page the stack has, and `tabBarHidden` or `sidebarHidden` hides a screen,
  rather than `href: null`.
- An array in an href's params stays an array.
- A layout's `ErrorBoundary` shows in the page that threw, under its header, rather than in the
  layout's place, and without one the router shows its own error page.
- [Testing](/guides/testing-apps/#routes) has no `toHaveRouterState`.
- `openWindow` opens a page in a window of its own, which Expo Router has no counterpart for, and
  `router` acts on the active window.
- The routes are in `src/app` or `app`, with no option for another directory.
- There are no server features, and nothing specific to the web. `Stack.Protected`, typed `name`s in
  `Stack.Screen`, and `dangerouslySingular` aren't there yet: use `Redirect` for a login.

## Adding it to an app

Add `@react-native-gtk/router`, with `@react-native-gtk/adwaita-navigation`, its peers, and
`@react-navigation/native`, to the app's dependencies. Metro then finds the routes in `src/app/` if
there is one, and in `app/` otherwise, with the platform's
[default Metro config](/getting-started/quick-start/#metro-and-babel), so an app without a
`metro.config.js` needs none. One with its own starts from that default, or adds `withRouter`,
which is what the default applies:

```js
// metro.config.js
const {getDefaultConfig} = require('@react-native/metro-config');
const {withRouter} = require('@react-native-gtk/router/metro');

module.exports = withRouter(getDefaultConfig(__dirname));
```

Add `.react-native-gtk/*.d.ts` to `include` in `tsconfig.json`, and `.react-native-gtk/` to
`.gitignore`, and run `generate-route-types` before type-checking.

Then name the router's entry as the app's `main`, as Expo Router's apps name `expo-router/entry`. It
runs the routes, under the app's name in `app.json`, with its schemes, and needs no `index.js`:

```json
// package.json
{
  "main": "@react-native-gtk/router/entry"
}
```

An app that runs code before its routes, or starts at another page, has an entry of its own
instead, which `main` names, such as `"main": "index.js"`. It renders `RouterRoot` with the routes
and schemes `withRouter` finds, and the name it registers it under as `appKey`, which the windows
`openWindow` opens show, with their page as the `initialHref` prop. `initialHref` starts the app
at another page, unless it launches with a URL of its scheme:

```js
// index.js
import {RouterRoot} from '@react-native-gtk/router';
import {name, routes, schemes} from '@react-native-gtk/router/app';
import {AppRegistry} from 'react-native';

AppRegistry.registerComponent(name, () => ({initialHref = '/notes'}) => (
  <RouterRoot context={routes} appKey={name} schemes={schemes} initialHref={initialHref} />
));
```
