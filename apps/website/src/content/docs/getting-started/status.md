---
title: Status
description: What works, what doesn't yet, and what React Native GTK won't do.
sidebar:
  order: 3
---

Everything in React Native's core works on GTK, as [reactnative.dev](https://reactnative.dev/docs/components-and-apis)
documents it, except what this page lists. Missing something you need?
[Open an issue](https://github.com/react-native-gtk/react-native-gtk/issues).

## Not yet

### React Native

- **`LayoutAnimation`** does nothing yet. Use `Animated`, which runs on the native driver.
- **Right-to-left layout.** Views lay out left to right, so `I18nManager.isRTL` is `false`.
- **`Intl`.** Hermes has it only on Android and iOS. Use
  [FormatJS's polyfills](https://formatjs.github.io/docs/polyfills/) with
  `I18nManager.localeIdentifier`, written with a hyphen (`pt-BR`).
- **`ScrollView`'s** drag and momentum events, snapping and `refreshControl`.
- **`Image`'s** animated images, which show their first frame, and `defaultSource`.
- **`TextInput`'s** `maxLength` when `multiline`, and `Text`'s `adjustsFontSizeToFit`.
- **`AppState`'s** `memoryWarning`.
- **Drag and drop**, and GTK's other controls: check buttons, sliders, drop-downs and progress bars.

### Adwaita

- Clamps, banners and toasts.
- The other rows: button, expander, combo and spin rows, and preferences pages and groups.
- The navigators' `transitionStart` and `transitionEnd` events.

### Packages

- The clipboard. React Native's own `Clipboard` is deprecated, and isn't there.
- Secure storage, in the system's secret service.
- Running in the background, and freedesktop's other portals.
- Video's full screen, audio and subtitle tracks, and the desktop's media controls.

### Shipping

- ARM. Apps build for x86_64 only.
- A Flatpak manifest ready to submit to Flathub.
- Tests of user flows with real input, beside the [Jest tests](/guides/testing-apps/).
- A window that remembers its size between runs.

## Known limitations

- **One pointer at a time.** GTK follows one finger, and one mouse button: another button going down
  cancels a press. Pens report no pressure, tilt or twist.
- **`screenX` and `screenY`** are the window's coordinates, as Wayland doesn't tell apps where their
  windows are.
- **`Alert.prompt`** does nothing, as only iOS has it.
- **`Linking.openSettings`** rejects, as the desktop has no settings page for an app.
- **`StatusBar` and `Vibration`** do nothing, so apps that use them run unchanged.
- **`Text`'s `selectionColor`** has no effect: the theme colors the selection.
- **`mixBlendMode`** isn't drawn.
- **A resize during a large update** can leave the views at the old size until the next commit
  ([why](/contributing/architecture/host/#a-resize-during-a-commit)).

## What we won't do

- **Other toolkits.** Apps use GTK and libadwaita. They run on any Linux desktop, and look like
  GNOME apps.
- **Windows and macOS.** React Native already has better options there.
- **All of Expo, or everything in React Native.** We implement what real desktop apps need, and
  follow Expo's APIs where they help, without depending on Expo.
- **React Native's `Button`**, which React Native is deprecating. Rendering it throws: use
  [`Button`](/api/gtk/button/) from `@react-native-gtk/gtk/components`, GTK's own button, which
  takes the same `title`, `onPress`, `color` and `disabled`.
