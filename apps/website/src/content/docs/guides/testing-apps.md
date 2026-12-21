---
title: Testing apps
description: Test screens with Jest and React Native Testing Library, which find GTK's components as a person does.
---

An app's tests run in [Jest](https://jestjs.io), with
[React Native Testing Library](https://oss.callstack.com/react-native-testing-library/). New apps
have them: `npm test` runs the tests in `__tests__/`.

```tsx
// __tests__/index.test.tsx
import {renderRouter, screen, userEvent} from '@react-native-gtk/router/testing-library';

test('welcomes, and opens the details', async () => {
  const user = userEvent.setup();
  await renderRouter('./app');
  expect(screen.getByText('Welcome')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', {name: 'Open Details'}));
  expect(screen).toHavePathname('/details');
});
```

Keep tests in `__tests__/`, never in `app/`, where each file is a page. A test runs the app's
JavaScript in Node, without GTK: it checks what a screen shows and how it responds. To see how it
looks, [drive the app](/guides/driving/).

## The preset

`@react-native-gtk/jest-preset` is the app's Jest config:

```json
"jest": {
  "preset": "@react-native-gtk/jest-preset"
}
```

`Platform.OS` is `'gtk'`, and the window is 800 by 600, so the navigators lay out as on a desktop.
It has a title bar as `app.json`'s `gtk.window.titleBar` says, so a `HeaderBar` under it reports an
error in your tests as in the app.
The preset mocks what's native, and runs the rest as the app does: the packages' JavaScript, React
Navigation and the router. It compiles React Native's, React Navigation's and `@react-native-gtk`'s
packages. Add other packages shipped as ES modules or TypeScript to `transformIgnorePatterns`,
starting from the preset's.

## GTK's components

A component GTK draws shows in a test as a person perceives it. Find it by its role and name, and
a press does what a click does:

| Component | Role |
| --- | --- |
| `Button` | `button`, named by its title, label or tooltip |
| `ToggleButton` | `togglebutton`, named by its title, label or tooltip, whose `accessibilityState` is `checked` while it's on |
| `DropDown` | `combobox`, named by its label, or by its chosen item without one, whose value is the chosen item's label; a press opens its items, `option`s |
| `MenuButton` | `button`, whose menu's items are `menuitem`s, or `checkbox`es with a check mark, or whose popover is a `dialog` named by its title |
| `ContextMenu` | A long press opens its menu |
| `Popover` | What it holds, then its content, a `dialog`, while visible |
| `ListBox`, `ListBoxFlatList` | `list` of `listitem`s, `selected` as their props say |
| `Entry`, `SearchEntry`, `PasswordEntry` | `TextInput`s |
| `SearchBar` | `search`, which holds its entry, a `TextInput`, while `searchMode` is on |
| `Svg` and icons | `img`, named by its label, or nothing without one |
| `Avatar` | `img`, named `Avatar of` its text |
| `Banner` | Its title, and its button, a `button` named by its label, while `revealed` |
| `ActionRow` | `listitem`, named by its title |
| `SwitchRow` | `switch`, named by its title |
| `ToggleGroup` | `radiogroup` of `radio`s |
| `Dialog` | `dialog`, named by its title, while visible |
| `Spinner` | busy `progressbar` |
| `ProgressBar` | `progressbar`, whose value is its progress, from 0 to 1, with its text |
| Stacks | Only the top page shows, with a `Back` button |
| Tabs | A `tablist` of `tab`s, and the page that shows, a `tabpanel` |
| Sidebars | `listitem`s, `selected` while their page shows |

```tsx
await user.press(screen.getByRole('button', {name: 'Options'}));
await user.press(screen.getByRole('menuitem', {name: 'Rename'}));
await user.press(screen.getByRole('switch', {name: 'Show Notifications'}));
await user.press(screen.getByRole('tab', {name: 'Sent'}));
```

A widget that keeps its state, as a switch row does, shows what its props say once the app has
rendered. One whose app ignores a press stays as it was.

## Routes

`@react-native-gtk/router/testing-library` renders [the pages](/guides/routing/) as the app does,
as Expo Router's testing library does, and has React Native Testing Library's API too.

```tsx
await renderRouter({index: Home, 'notes/[id]': Note}, {initialUrl: '/notes/1?sort=date'});

expect(screen).toHavePathname('/notes/1');
expect(screen).toHaveSegments(['notes', '[id]']);
expect(screen).toHaveSearchParams({id: '1', sort: 'date'});
await testRouter.push('/settings');
```

`renderRouter` takes a directory, such as `'./app'`, components by their paths, or a directory
with some of them replaced: `{appDir: './app', overrides: {'notes/[id]': Note}}`.

## Clipboard, files, notifications and video

The clipboard, the file system, notifications and video work in memory. Each test starts as a new
app does, and does what the user or the desktop would, with each package's `/jest`:

```tsx
import {chooseFiles} from '@react-native-gtk/file-system/jest';

chooseFiles([new File(Paths.document, 'notes.md')]);
await user.press(screen.getByRole('button', {name: 'Open'}));
```

| Module | |
| --- | --- |
| `@react-native-gtk/clipboard/jest` | `clipboardText()` gives the clipboard's text, and `copyFromOtherApp(text)` copies as another app, or copies what isn't text with `null` |
| `@react-native-gtk/file-system/jest` | `chooseFiles(files)` answers the next file dialog, or cancels it with `null` |
| `@react-native-gtk/notifications/jest` | `notifications()` gives those that show, and `pressNotification(id, action)` presses one |
| `@react-native-gtk/video/jest` | `loadVideo`, `advanceVideo` and `failVideo` load, play on and fail a player |

`@react-native-gtk/sqlite`'s databases, and its key-value store, are in memory, on Node's SQLite,
so tests run the app's real SQL.

## Your own native packages

A native package of the app's own has its components mocked as elements named after them. Mock its
modules in a setup file, which `setupFiles` names:

```js
// jest.setup.js
jest.mock('./packages/weather/src/NativeWeather', () => ({
  __esModule: true,
  default: {getForecast: jest.fn(async () => [])},
}));
```
