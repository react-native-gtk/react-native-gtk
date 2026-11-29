---
title: Keyboard focus
description: How views take the keyboard focus on GTK, and what React Native's focus API maps to.
sidebar:
  order: 4
---

Keyboard users move through an app with Tab and Shift+Tab. GTK moves its focus through the
widget tree; this design lets React Native's views take part, with the API React Native has
released for it.

## Scope

React Native's view focus API, as Android implements it:

- **`focusable`**, and `tabIndex`, which `View` turns into `focusable` (`0` is focusable, `-1`
  is not). A focusable view can take the focus from the keyboard.
- **`onFocus` and `onBlur`**, sent when a view takes and loses the focus.

Not included, as React Native has not released them: key events (`onKeyDown`, `onKeyUp`, behind
the `enableKeyEvents` feature flag) and `ref.focus()` and `ref.blur()` on views (behind
`enableImperativeFocus`). Both flags default to false, and are released nowhere yet. They come
once React Native releases them. Android's `nextFocusDown` and the other `nextFocus` props,
for its directional pads, are not included either.

## Props

The host builds ReactCommon's `platform/cxx` view props, which have no `focusable`, and whose
traits let React Native flatten any view away. The host gets GTK view props, in
`host/platform/react/renderer/components/view`, as it does for text layout:

- `HostPlatformViewProps` adds `focusable` to `BaseViewProps`, parsed as Android parses it.
- `HostPlatformViewTraitsInitializer` keeps a focusable view (`formsView`), so it has a widget to
  focus, and marks it keyboard focusable (`isKeyboardFocusable`), as Android does.
- `HostPlatformViewEventEmitter` and `HostPlatformTouch` are the base ones, as on `cxx`.

`ReactNative.cmake` drops upstream's `rrc_view` and builds the module's shared sources with these.

## Mounting

`GtkMountingManager` applies what every view has, so it sets each view's widget focusable from
its props. Each view widget follows its own focus: when the widget itself becomes the window's
focus widget, its event emitter sends `onFocus`, and `onBlur` when it stops. The focus moving
inside a view, into a text input or a switch, is no focus of the view's. A `TextInput` keeps
sending its own focus events, from its editor, as the focus enters it and leaves it.

Both follow the window's focus widget (`KeyboardFocusWatch`), not GTK's focus events or state
flags, which take another window making the app's inactive, as an alert or a file chooser does,
as the focus leaving, and its coming back as the focus returning. Android and iOS keep a view's
focus then, so a view sends no `onBlur` as the window becomes inactive, and no `onFocus` as it
becomes active again, and a `TextInput` with `clearTextOnFocus` keeps its text.

Presses do not focus views, as on Android, where views are not focusable in touch mode: a
focusable view takes the focus from the keyboard only. GTK's own widgets keep their behavior: a
`Switch` takes the focus from the keyboard, as a `GtkSwitch` does.

## Text

A `Text` that can be selected takes the focus whatever its `focusable` prop, as on Android, from a
press too, as a selectable `GtkLabel` does. So does a `Text` with links in it, from the keyboard.
Tab stops on the `Text`, selecting all of it if it can be selected, as GTK's
`gtk-label-select-on-focus` setting says, then on each link in turn, with Shift+Tab going back
through them. The theme's focus ring goes around the `Text`, or, while the keyboard is on a link,
the theme's ring for a focused link around the link's text alone, as a `GtkLabel` draws it
(`Theme::focusedLinkOutline`, generated from the stylesheet's `link:focus:focus-visible`). A
selectable `Text`'s caret is as wide as GTK draws one, from `gtk-cursor-aspect-ratio`.

## Activation

A focused view activates with Enter or Space, as GTK's buttons do: its event emitter sends
`click` with no pointer fields, as Android's click listener on a focusable view does.
`Pressable`, which is focusable by default, turns such a click into `onPress`, and ignores the
clicks pointer events bring, which its presses already handle. So a keyboard user reaches a
button with Tab and presses it with Space. On a link in a `Text`, the click goes to that nested
`Text` (`activationEventEmitter`).

## Order

Tab, Shift+Tab and the arrow keys move the focus as in every GTK app: through each widget's
children by their position on the screen, top to bottom, then in reading order, which right to
left languages reverse, and forward to a focusable widget before its children. Android and the
web follow the tree instead, but for the usual layouts the two agree, and where they differ,
with absolute positions or reversed directions, the position is what the user sees. The
children are those of the mounted widgets: React Native mounts a view's children in an
ancestor unless the view forms a stacking context, so they move with the ancestor's.

While a `Modal` shows, the focus moves into it, to its first focusable view, or to the modal
itself if it has none, and only moves through it, as in a GTK dialog. Escape in it sends
`onRequestClose`. When it closes, the focus goes back to where it was.

## Focus indicator

A view draws no focus indicator. React Native draws none on Android or iOS, where apps style a
focused view themselves, from `onFocus` and `onBlur`. GTK's theme draws a ring only around its
own widget types, so a custom widget it does not know, as a view is, gets none either. GTK's
widgets in views keep their ring: a `Switch`'s and a `TextInput`'s editor show the theme's.

## Testing

The scenarios press Tab, Shift+Tab, Return and Escape as a person does, with real input. The `Focus` screen lists the focus and blur
events of focusable views, written in another order than they are placed, with a view that is
not focusable, which a button gives the focus of assistive technologies, and a `Pressable`
that counts its presses, and keeps the focus as it becomes a link. The `Modal` screen keeps the focus in
a dialog, and closes it with Escape. The `WindowFocus` screen opens an alert from a focused
`TextInput` and from a focused button, and lists their focus events, with real input.
