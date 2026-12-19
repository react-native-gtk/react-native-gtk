<!-- BEGIN:react-native-gtk -->
# React Native GTK

This app is built with React Native GTK: React Native for Linux, rendered with real GTK 4 and
libadwaita widgets. It is not a webview, not React Native for the web, and not Expo. What you
know of React Native holds, but GTK differs in places: read the docs before you write code.

## Docs

The docs of the version installed are in `node_modules/@react-native-gtk/gtk/docs/`: start at
`index.md`, and read the guide for what you are about to do. `getting-started/status.md` says what
doesn't work yet, and `guides/styling.md` how to style views in the theme's colors. React Native's
own API is documented at https://reactnative.dev.

## How apps are written

- `Platform.OS` is `'gtk'`, and `Platform.select` takes a `gtk` key. TypeScript knows both
  through the gtk package's types for `react-native`, which `tsconfig.json` takes by extending
  `@react-native-gtk/gtk/typescript-config`.
- Build the interface from GTK's and libadwaita's widgets, in `@react-native-gtk/widgets`, named
  as GTK and libadwaita name them, so the app looks and behaves as a GNOME app: `PreferencesPage`
  and `PreferencesGroup` for settings, `BoxedList` for forms, with `ActionRow`, `SwitchRow`,
  `ComboRow`, `EntryRow` and `PasswordEntryRow`, `StatusPage` for an empty pane, `Banner` under
  the header bar for a lasting state, such as being offline, `Avatar` for a person's picture, and
  a `ToastOverlay` around the app, whose `useToastOverlay()` shows a toast when something just
  happened, such as a delete to undo; `Button`, `MenuButton`, `ContextMenu` and `DropDown`;
  `Entry`, `SearchEntry` and `PasswordEntry` for text fields; and `ListBox` for lists
  (`guides/widgets.md`). React Native's `ActivityIndicator` is libadwaita's spinner, for while
  something loads.
- For text, use `Text` from `@react-native-gtk/widgets`, with libadwaita's typography
  (`variant="title-1"`, `heading`, `caption`…). Text without a color, React Native's too, is in the
  theme's, which follows dark mode.
- Take colors from the theme, never hardcoded: `PlatformColor('accent-bg-color')` and libadwaita's
  other [variables](https://gnome.pages.gitlab.gnome.org/libadwaita/doc/main/css-variables.html),
  which follow dark mode and the accent color.
- The app's windows and their keyboard shortcuts are `AppWindow` and `Shortcuts`, from
  `@react-native-gtk/gtk`. The windows have no title bar (`app.json`'s `gtk.window.titleBar` is
  false), so every screen shows a header bar, with the window's controls: the navigators' pages
  have one, and a screen of your own puts a `HeaderBar` in a `ToolbarView`.
- Give a button with an icon alone a `tooltip`, as GNOME's guidelines ask, which also names it for
  screen readers: `<Button icon={HeartIcon} tooltip="Add to favorites" />`. Every view takes it.
- Icons are GNOME's, from `@react-native-gtk/icons`: `<LoupeIcon size={16} />`. Search
  `node_modules/@react-native-gtk/icons/icons.json` by keyword (`guides/icons.md`).
- Each file in `app/` is a route, with Expo Router's conventions, from `@react-native-gtk/router`
  (`guides/routing.md`). Routes are typed: `npm run typecheck` fails on an href with no route.
- The app ships as a Flatpak: what it needs beyond a window, such as the network for `fetch`, is a
  permission in `app.json`'s `gtk.flatpak.finishArgs` (`guides/flatpak.md`). If `gtk.flatpak` is
  `false`, it builds, runs and ships with the system's libraries instead, with no permissions
  (`guides/without-flatpak.md`).
- It needs no `metro.config.js` or `babel.config.js`: the CLI gives Metro the platform's.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run gtk` | Build the development build in Flatpak's GNOME SDK, or without Flatpak with the system's libraries, and run it, with Metro |
| `npm run gtk -- --mode release` | Build the app's Flatpak, install it and run it, with the permissions people get, or without Flatpak, build the release and run it |
| `npm run build` | Build the Flatpak to share, in `build/flatpak`, or without Flatpak, install the release in `build/system/install` |
| `npm test` | Run the tests in `__tests__/`, with Jest and React Native Testing Library |
| `npm run typecheck` | Type-check the app and its routes |
| `npm run format` | Format the code |

## Checking your work

`npx react-native drive-gtk` runs the development build in a window on a 1920 by 1080 headless
desktop of its own, and drives it with a person's mouse and keyboard, a command at a time. The app
keeps running between commands, and Fast Refresh applies each edit:

```sh
npx react-native drive-gtk start              # builds and runs the app; returns once it shows
npx react-native drive-gtk screenshot         # prints the PNG's path: look at it
npx react-native drive-gtk tree               # what the window holds, as a screen reader reads it
npx react-native drive-gtk click 120 80       # the screenshot's pixels, from its top left corner
npx react-native drive-gtk type 'Hello'
npx react-native drive-gtk key Tab Control+a Return
npx react-native drive-gtk scroll 400 300 down 3
npx react-native drive-gtk resize 360 600     # as dragging its edge does, down to its minimum
npx react-native drive-gtk logs               # what the app logged since the last logs
npx react-native drive-gtk open myapp://notes/1   # as another app opens a link or file with it
npx react-native drive-gtk stop
```

The driven app has what the development build stored, as `npm run gtk` runs it, such as a
signed-in account: act on it as on the developer's own data. Each command returns once the app has
settled, and prints the errors the app logged since the last. After each change, look at a
screenshot and check `logs`. `npx react-native drive-gtk help` lists every command.

When the user asks for a video of the app, such as one that presents it, `start --scale=2` runs
the desktop at a high-density screen's scale, with points still the window's own (half a
screenshot's pixels), `record demo.mp4` records the window until `stop-recording`, which prints
the video's path, and the waits between commands are left out (`guides/driving.md`).

When the user asks why the app is slow, `start --profile` collects GTK's marks, and `marks`
prints those since the last: frames (`Frameclock cycle`, `Presented window`), input (`Event`) and
startup, in milliseconds from the app's start. The desktop draws in software: compare its times
with each other, before and after a change, rather than with a screen's (`guides/driving.md`).

Test what each screen shows and how it responds with React Native Testing Library, in
`__tests__/`, never in `app/`, and find what a test checks as a person does: by text, role and
label. `renderRouter` from `@react-native-gtk/router/testing-library` renders the routes, and
`expect(screen).toHavePathname(…)` checks where a press went (`guides/testing-apps.md`). Before
finishing, run `npm run typecheck` and `npm test`.
<!-- END:react-native-gtk -->
