# HelloWorld

A native Linux app built with React Native GTK: real GTK and libadwaita widgets, not a webview.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run gtk` | Build the app and run it, with Metro |
| `npm run gtk:release` | Build for release and run it |
| `npm run doctor` | Check this system can build it. `npx react-native doctor-gtk --json` for JSON |
| `npm run typecheck` | Type-check the app |
| `npx react-native autolink-gtk --output <dir>` | Runs when the app is configured, to link native packages |

## Checking your work

A development build can save what it shows, and simulate input, then quit:

```sh
RNGTK_SCREENSHOT=out.png RNGTK_SCREENSHOT_DELAY=2000 npm run gtk
RNGTK_CLICK=120,80 RNGTK_SCREENSHOT=out.png npm run gtk
```

Look at the screenshot to check what you changed.

## Writing the app

- It's React Native: `View`, `Text`, `StyleSheet` and the rest work as usual.
- `Platform.OS` is `'gtk'`.
- `@react-native-gtk/adwaita` has libadwaita's components, named as libadwaita names them.
- `@react-native-gtk/adwaita-navigation` has React Navigation's navigators on them.
- Set a text color, following `useColorScheme()`: text is black unless you do.
