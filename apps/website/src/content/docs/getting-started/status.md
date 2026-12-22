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

- **`Intl`.** Hermes has it only on Android and iOS. Use
  [FormatJS's polyfills](https://formatjs.github.io/docs/polyfills/) with
  `I18nManager.localeIdentifier`, written with a hyphen (`pt-BR`).
- **`ScrollView`'s** drag and momentum events, snapping and `refreshControl`.
- **`Image`'s** animated images, which show their first frame, and `defaultSource`.
- **`TextInput`'s** `maxLength` when `multiline`, and `Text`'s `adjustsFontSizeToFit`.
- **Drag and drop.**

### Widgets

- GTK's other controls: check buttons and sliders.
- `DropDown`'s items with icons, and its search.
- Other controls in a `SearchBar`, beside its entry, such as a filter.
- Clamps.
- The other rows: button, expander and spin rows.
- The navigators' `transitionStart` and `transitionEnd` events.
- `ToolbarView`'s bar heights, which keep content that extends under the bars clear of them.

### Packages

- The clipboard's images and other formats: the [clipboard](/guides/clipboard/) has text.
- Secure storage, in the system's secret service.
- `@react-native-async-storage/async-storage`, which libraries such as Supabase's auth keep their
  sessions in. Apps keep theirs in the [key-value store](/guides/storage/#settings).
- Running in the background, and freedesktop's other portals.
- Notifications' images, sounds, categories and replies typed in the notification.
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
  Whether a window has a title bar is [`gtk.window.titleBar`](/reference/app-json/#its-window), in
  `app.json`.
- **`View`'s `experimental_onSafeAreaInsetsChange`** is never sent, as a window on the desktop has
  no unsafe area.
- **`Text`'s `selectionColor`** has no effect: the theme colors the selection.
- **Undo in a `TextInput`** brings text back without the style of the `Text` nested in it: like
  typed text, it takes the style of the text before it. Changing the nested `Text`'s styles can't
  be undone, and clears the undo history, as changing the input's text from JavaScript does. An
  app that keeps the history itself, styles and selection included, turns the input's off with
  `undoEnabled={false}`, GTK's own prop, and undoes through [`Shortcuts`](/api/gtk/shortcuts/).
- **`mixBlendMode`** isn't drawn.
- **`ProgressBar`** is never narrower than the theme makes a progress bar: in a narrower parent, it
  overflows.
- **Notifications** can't be scheduled, listed or counted on the app's icon, as the desktop's
  portal only shows and withdraws them, and push notifications don't come. A press on a button
  while the app isn't running opens its window, as React runs only with one.
- **SQLite's** integers beyond `Number.MAX_SAFE_INTEGER` lose precision, and a database tells the
  app nothing as it changes, so Drizzle's `useLiveQuery` isn't there.
- **A resize during a large update** can leave the views at the old size until the next commit
  ([why](/contributing/architecture/host/#a-resize-during-a-commit)).

## What we won't do

- **Other toolkits.** Apps use GTK and libadwaita. They run on any Linux desktop, and look like
  GNOME apps.
- **Windows and macOS.** React Native already has better options there.
- **All of Expo, or everything in React Native.** We implement what real desktop apps need, and
  follow Expo's APIs where they help, without depending on Expo.
- **A pulsing `ProgressBar`** for work whose length isn't known: show an
  [`ActivityIndicator`](https://reactnative.dev/docs/activityindicator), as GNOME's guidelines do.
- **React Native's `Button`**, which React Native is deprecating. Rendering it throws: use
  [`Button`](/api/widgets/button/) from `@react-native-gtk/widgets`, GTK's own button, which
  takes the same `title`, `onPress`, `color` and `disabled`.
