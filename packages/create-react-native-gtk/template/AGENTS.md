# Hello World

A native Linux app built with React Native GTK: real GTK and libadwaita widgets, not a webview.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run gtk` | Build the app in Flatpak's GNOME SDK and run it there, with Metro. It needs only Flatpak, and says so if it's missing. |
| `npm run gtk -- --mode release` | Build the app's Flatpak, install it for this user and run it, with the permissions people will get |
| `npm run build` | Build the app's Flatpak to share: `build/flatpak/hello-world.flatpak` |
| `npm run typecheck` | Type-check the app |
| `npm run format` | Format the app's code, in React Native's style (oxfmt) |
| `npx react-native autolink-gtk --output <dir>` | Runs when the app is configured, to link native packages |

## Checking your work

`npx react-native drive-gtk` runs the app's development build on an 800 by 600 headless desktop
of its own, and drives it with a person's mouse and keyboard, a command at a time. The app keeps
running between commands, and Fast Refresh applies each edit you make:

```sh
npx react-native drive-gtk start              # builds and runs the app, with Metro; returns once it shows
npx react-native drive-gtk screenshot         # prints the PNG's path: look at it
npx react-native drive-gtk tree               # what the window holds, as a screen reader reads it
npx react-native drive-gtk click 120 80       # the window's pixels, from its top left corner
npx react-native drive-gtk type 'Hello'
npx react-native drive-gtk key Tab Control+a Return
npx react-native drive-gtk scroll 400 300 down 3
npx react-native drive-gtk logs               # what the app logged since the last logs
npx react-native drive-gtk stop               # closes the app, and the Metro start started
```

Each command returns once the app has settled, so a screenshot after a click shows its result.
`npx react-native drive-gtk help` lists every command; `start --color-scheme dark` runs it dark.
Each session starts with nothing stored. Take a screenshot after each visible change, and check
`logs` for errors. The first `start` builds what the desktop needs, once, which takes a few
minutes.

## Flatpak

The app ships as a Flatpak on the GNOME runtime, sandboxed, with a manifest generated from `app.json`
and `package-lock.json` into `build/flatpak`. It can show a window and use the GPU. For anything else
it needs, add a permission to `gtk.flatpak.finishArgs` in `app.json`, such as `--share=network`
for `fetch`. A development build can reach the network for Metro, whatever `app.json` says, so check
what uses the network with `npm run gtk -- --mode release`.

## Writing the app

- It's React Native: `View`, `Text`, `StyleSheet` and the rest work as usual.
- `Platform.OS` is `'gtk'`.
- `@react-native-gtk/adwaita` has libadwaita's components, named as libadwaita names them.
- Each file in `app/` is a route, with Expo Router's conventions (`_layout`, `index`, `[id]`,
  `[...rest]`, `(group)`, `+not-found`). `@react-native-gtk/router` has `Stack`, `Tabs`, `Sidebar`,
  `Slot`, `Link`, `Redirect`, `router`, `useRouter`, `useLocalSearchParams` and `usePathname`.
- Routes are typed: `npm run typecheck` fails on an href with no route. Read a route's params with
  `useLocalSearchParams<'/notes/[id]'>()`.
- `@react-native-gtk/icons` has GNOME's icons, under its names: `<LoupeIcon size={16} />`. They
  follow the theme's text color. To find one, search `node_modules/@react-native-gtk/icons/icons.json`,
  which has each icon's keywords. For a tab's or a sidebar row's, pass it as `tabBarIcon: LoupeIcon` or `sidebarIcon: LoupeIcon`.
- `Button` from `react-native` is a real GtkButton. For the theme's styles and icons, use
  `Button` from `@react-native-gtk/gtk/button`: `<Button title="Save" appearance="suggested" />`.
- For a text field, use `Entry`, `SearchEntry` or `PasswordEntry` from
  `@react-native-gtk/gtk/entry`, real GTK entries with `TextInput`'s props. `TextInput` has no frame, for a design of your own.
- For a form, put `EntryRow` and `PasswordEntryRow` in a `BoxedList`, from
  `@react-native-gtk/adwaita`: GNOME's boxed lists, with `TextInput`'s props and a `title`.
- For an empty list, or a pane with nothing to show yet, use `StatusPage` from
  `@react-native-gtk/adwaita`: an icon, a title and a description, with a button below if needed.
- While something loads, render `Spinner` from `@react-native-gtk/adwaita`, sized by its style.
- For a person's or a group's picture, use `Avatar` from `@react-native-gtk/adwaita`: its `size`,
  its `text` with `showInitials`, and an `image`, which shows once it has loaded.
- For text, use `Text` from `@react-native-gtk/adwaita`: React Native's `Text` in the theme's
  color, which follows dark mode, with libadwaita's typography: `<Text variant="title-1">`,
  `heading`, `body`, `caption`, `monospace` and the rest, `dimmed` and `numeric`. Text from
  `react-native` is black unless its style sets a color.
- For other colors, use the theme's, which follow dark mode and the accent color:
  `PlatformColor('accent-bg-color')`, with libadwaita's
  [variable names](https://gnome.pages.gitlab.gnome.org/libadwaita/doc/main/css-variables.html).
- The app needs no `metro.config.js` or `babel.config.js`: the CLI gives Metro the platform's
  default, which has the router and the icons. To change it, add a `metro.config.js` that starts
  from `getDefaultConfig` in `@react-native-gtk/gtk/metro-config`.
