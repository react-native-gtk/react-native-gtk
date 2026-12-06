---
title: Testing apps
description: Test screens with Jest and React Native Testing Library, which find GTK's components as a person does.
---

An app's tests run in [Jest](https://jestjs.io), with
[React Native Testing Library](https://oss.callstack.com/react-native-testing-library/), as a React
Native app's do. New apps have them: `npm test` runs the tests in `__tests__/`.

```tsx
// __tests__/index.test.tsx
import {renderRouter, screen, userEvent} from '@react-native-gtk/router/testing-library';

test('greets the name typed, and opens the details', async () => {
  const user = userEvent.setup();
  await renderRouter('./app');

  await user.type(screen.getByLabelText('Your name'), 'Ada');
  expect(screen.getByText('Hello, Ada!')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', {name: 'Open details'}));
  expect(screen).toHavePathname('/details');
});
```

Tests go in `__tests__/`, never in `app/`, where each file is a route.

A test renders the app's JavaScript in Node, without GTK: it checks what a screen shows and how it
responds to presses and typing. How it looks is the running app's to check.

## The preset

`@react-native-gtk/jest-preset` is the app's Jest config, which `package.json` names:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset"
}
```

It builds on React Native's own preset, and resolves modules as Metro does for the app, so
`Platform.OS` is `'gtk'`, and `Platform.Version` the GTK version apps require, `'4.24.0'`, outside a
Flatpak, with no desktop's name and no system version. The window is
800 by 600, at scale 1, so the navigators lay out as on a desktop. It compiles
the code with the Babel config Metro gives the app, the app's `babel.config.js` if it has one, with
[the icons' plugin](/guides/icons/#only-the-icons-the-app-uses). It mocks what's native, the host's
modules and components, and runs the rest as the app does: the packages' JavaScript, React
Navigation and the router.

A test file that imports a dependency shipped as ES modules or TypeScript needs it compiled too.
The preset compiles React Native's, React Navigation's and `@react-native-gtk`'s. Add others to
`transformIgnorePatterns`, starting from the preset's:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset",
  "transformIgnorePatterns": [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-gtk|@react-navigation|some-package)/)"
  ]
}
```

## GTK's components in tests

A component GTK draws shows in a test as a person perceives it, so the Testing Library's queries
find it by its text, role, name and state, and a press does what a click does:

| Component | In a test |
| --- | --- |
| [`Button`](/reference/components/#button), and `Button` from `react-native` | A `button`, named by its title or its `accessibilityLabel`, or its `tooltip` without either, as GTK names it, and described by its `accessibilityHint`, or its `tooltip` without one. A press calls `onPress`, unless it's disabled. |
| [`MenuButton`](/reference/components/#menubutton) | A `button`, named as a `Button` is, `expanded` while its menu is open. A press opens or closes the `menu`, whose items are each a `menuitem`, or a `checkbox` with a check mark, `checked` or not. A press on an item chooses it and closes the menu. One with a submenu shows the submenu instead, after an item named after it that goes back. |
| [`ContextMenu`](/reference/components/#contextmenu) | A long press opens its menu, as a finger's does, with items as `MenuButton`'s. |
| [`ListBox`](/reference/components/#list-box) and `ListBoxFlatList` | A `list` of rows, each a `listitem` named by what it holds, and `selected` as its prop says. A press on a row selects it, if the list lets a person select it, then activates it. |
| [`Entry`, `SearchEntry` and `PasswordEntry`](/reference/components/#entry) | `TextInput`s. |
| [`Svg`](/reference/components/#svg) and [icons](/guides/icons/) | An `img`, named by its `accessibilityLabel`, or nothing without one, as it's decoration. |
| [`ActionRow`](/guides/adwaita/#boxed-lists) | A `listitem`, named by its title and described by its subtitle, between what it shows before and after. A press activates it, with `onActivate`. |
| [`SwitchRow`](/guides/adwaita/#boxed-lists) | A `switch`, named by its title, `checked` as its value says. A press toggles it, unless it's disabled. |
| [`ToggleGroup`](/guides/adwaita/#toggle-groups) | A `radiogroup` of `radio`s, each named by its label, or its tooltip without one, and `checked` while it's active. A press makes it active. |
| [`Dialog`](/guides/adwaita/#dialogs) | While it's visible, a `dialog` named by its title. Its header bar's `Close` button, and the `accessibilityEscape` event, ask to close it. |
| [`StatusPage`](/guides/adwaita/#status-pages) | Its title and description, then what it holds. |
| [`Avatar`](/guides/adwaita/#avatars) | An `img`, named after who it shows: `Avatar of Ada Lovelace`. |
| [`Spinner`](/guides/adwaita/#spinners) | A busy `progressbar`. |
| [`Text`](/guides/adwaita/#text) | Text, in GNOME's default fonts. |
| [Stacks](/guides/navigation/#stack): `NavigationView` | Only its top page shows. Its header bar shows the page's title, and a `Back` button, which pops it. |
| [Tabs](/guides/navigation/#tabs): `ViewStack` and its switchers | Only its visible page shows, a `tabpanel` named by its title. A switcher is a `tablist`, whose `tab`s are each named by their page's title, with its badge, and `selected` while it shows. A press shows it. |
| [Sidebars](/guides/navigation/#sidebar): `NavigationSplitView` and `ViewSwitcherSidebar` | The sidebar's rows are `listitem`s, `selected` while their page shows, which a press shows. Collapsed, it shows the sidebar or the content, whose `Back` button goes to the sidebar. |

```tsx
await user.press(screen.getByRole('button', {name: 'Options'}));
await user.press(screen.getByRole('menuitem', {name: 'Rename'}));

await user.press(screen.getByRole('switch', {name: 'Show Notifications'}));
expect(screen.getByRole('switch', {name: 'Show Notifications'})).toBeChecked();

await user.press(screen.getByRole('tab', {name: 'Sent'}));
await user.press(screen.getByRole('button', {name: 'Back'}));
```

A widget that keeps its own state, as a switch row, a toggle group or a view stack, shows what its
props say once the app has rendered, as the widget does: one whose app ignores a press stays as it
was.

## Routes

`@react-native-gtk/router/testing-library` renders [the routes](/guides/routing/) as the app does,
as Expo Router's `expo-router/testing-library` does. It has React Native Testing Library's API too,
so a test imports both from it.

`renderRouter(routes, {initialUrl})` renders them, at `initialUrl`, or `/`, with
`render`'s options. The routes are:

| `routes` | |
| --- | --- |
| `'./app'` | The route files of a directory, relative to the directory Jest runs in. |
| `{appDir: './app', overrides: {'notes/[id]': Note}}` | Those, with some of them replaced. |
| `{_layout: Layout, index: Home, 'notes/[id]': Note}` | Inline: components, or what a file exports, by their paths without an extension. |
| `['index', 'notes/[id]']` | Their paths alone, whose screens show nothing. |

```tsx
await renderRouter({index: Home, 'notes/[id]': Note}, {initialUrl: '/notes/1?sort=date'});

expect(screen).toHavePathname('/notes/1');
expect(screen).toHavePathnameWithParams('/notes/1?sort=date');
expect(screen).toHaveSegments(['notes', '[id]']);
expect(screen).toHaveSearchParams({id: '1', sort: 'date'});
```

The matchers check the page in focus: its pathname, as `usePathname` gives it, with its other params
as a query, its segments, as `useSegments` gives them, and its params, as `useGlobalSearchParams`
gives them. `testRouter` is the [router](/guides/routing/#navigating), whose navigation a test
awaits: `await testRouter.push('/settings')`. `testRouter.openWindow` resolves with the window
as `AppWindow.open`'s mock does, without rendering it.

## Files, notifications and video

The [file system](/guides/file-system/), [notifications](/guides/portals/#notification) and
[video](/guides/video/) work in memory, as a desktop does, and the test does what the user or the
desktop would, from each package's `/jest`. Each test starts as a new app does: with its directories
empty, no notifications and no players.

```tsx
import {File, Paths} from '@react-native-gtk/file-system';
import {chooseFiles} from '@react-native-gtk/file-system/jest';

await new File(Paths.document, 'notes.md').write('# Notes');
chooseFiles([new File(Paths.document, 'notes.md')]);
await user.press(screen.getByRole('button', {name: 'Open'}));
```

| Package | |
| --- | --- |
| `@react-native-gtk/file-system/jest` | `chooseFiles(files)` answers the next file dialog, with the files or directories the user picks, or `null` for cancelling it. A dialog the test didn't answer fails. The files are in memory, with the package's errors: `Paths.document` is `file:///app/data/`, and `Paths.cache` `file:///app/cache/`. |
| `@react-native-gtk/portals/jest` | `notifications()` gives the notifications that show, each with its ID. `pressNotification(id, action)` presses one, or its button with the action, which withdraws it, and the app hears once it listens. |
| `@react-native-gtk/video/jest` | A player loads only as the test says. `loadVideo(source, {duration, width, height})` loads it, `advanceVideo(source, seconds)` moves one that plays forward, to its end, and `failVideo(source, message)` fails it. |

## The app's own native packages

A native package of the app's own has its components mocked as React Native's preset mocks them: a
component shows as an element named after it, with its props. Its modules need mocks of the app's,
in a setup file Jest runs before each test file:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset",
  "setupFiles": ["<rootDir>/jest.setup.js"]
}
```

```js
// jest.setup.js
jest.mock('./packages/weather/src/NativeWeather', () => ({
  __esModule: true,
  default: {getForecast: jest.fn(async () => [])},
}));
```
