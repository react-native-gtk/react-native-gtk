---
title: Accessibility
description: How people using a screen reader or the keyboard use your app, and how to check it.
---

Your app's views are GTK widgets, so screen readers such as Orca read them as they read any GNOME
app, and the keyboard reaches them. React Native's accessibility API works as
[reactnative.dev](https://reactnative.dev/docs/accessibility) documents it.

```tsx
<Pressable accessibilityRole="button" accessibilityLabel="Play Night Bus" onPress={play}>
  <Text>Night Bus</Text>
</Pressable>
```

## What a screen reader reads

- A `Text` reads as its text. A `Pressable` with text in it is a button named by its text, unless
  `accessibilityLabel` names it.
- A button with only an icon needs a name. `tooltip`, which every view takes on GTK, names a view
  that has no other name, and shows under the pointer.
- `accessibilityRole`, `accessibilityState`, `accessibilityValue`, `accessibilityHint` and
  `accessibilityActions` describe a view, and GTK's and Adwaita's components describe themselves.
- A live region (`accessibilityLiveRegion`), or `AccessibilityInfo.announceForAccessibility`,
  announces a change.
- `AccessibilityInfo` says whether a screen reader runs, and whether the person asked for reduced
  motion or more contrast in GNOME's Settings.

## The keyboard

Tab and Shift+Tab move through what can take the focus: GTK's components, `TextInput`, and every
`Pressable`. A `View` takes it with `focusable`. Enter and Space press what has the focus. Views
also take `ref.focus()`, `onFocus`, `onBlur`, `onKeyDown` and `onKeyUp`.

## Checking it

`npx react-native drive-gtk tree` prints the app as a screen reader reads it: each role, name and
state ([Driving your app](/guides/driving/)). In Jest, Testing Library finds components by the same
roles and names ([Testing apps](/guides/testing-apps/)). On GNOME, Super+Alt+S turns Orca on and
off.

How it maps onto GTK is in the contributor docs:
[Accessibility](/contributing/architecture/accessibility/) and
[Keyboard focus](/contributing/architecture/focus/).
