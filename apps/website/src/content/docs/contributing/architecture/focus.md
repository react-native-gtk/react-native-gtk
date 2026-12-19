---
title: Keyboard focus
description: How views take the keyboard focus on GTK, what React Native's focus API maps to, and how key events reach views.
sidebar:
  order: 4
---

Keyboard users move through an app with Tab and Shift+Tab. GTK moves its focus through the
widget tree; this design lets React Native's views take part, and hear the keys pressed while
they have it.

## Scope

React Native's view focus API, as Android implements it:

- **`focusable`**, and `tabIndex`, which `View` turns into `focusable` (`0` is focusable, `-1`
  is not). A focusable view can take the focus from the keyboard.
- **`onFocus` and `onBlur`**, sent when a view takes and loses the focus.
- **`ref.focus()` and `ref.blur()`** on every view, not only on a `TextInput`.
- **`onKeyDown` and `onKeyUp`**, and their capture phases, `onKeyDownCapture` and
  `onKeyUpCapture`, sent to the focused view.

React Native has these last two behind feature flags, `enableImperativeFocus` and
`enableKeyEvents`, which only Android implements so far, and which the host turns on. Their API is
the web's, so it is unlikely to change, but it could before React Native releases it on every
platform. Android's `nextFocusDown` and the other `nextFocus` props, for its directional pads, are
not included.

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
flags, which take another window making the app's inactive, as a file chooser does, as the focus
leaving, and its coming back as the focus returning. An alert shows in the window, and takes its
focus widget until it closes, and gives it back: the host keeps the views' focus while it shows
(`keepKeyboardFocus`). Android and iOS keep a view's focus then, so a view sends no `onBlur` as
the window becomes inactive or an alert shows, and no `onFocus` as it becomes active again or the
alert closes, and a `TextInput` with `clearTextOnFocus` keeps its text.

Presses do not focus views, as on Android, where views are not focusable in touch mode: a
focusable view takes the focus from the keyboard only. GTK's own widgets keep their behavior: a
`Switch` takes the focus from the keyboard, as a `GtkSwitch` does, and a `DropDown` from the
keyboard and as its popover closes, as a `GtkDropDown` gives it back to its button.

## Text

A `Text` that can be selected takes the focus whatever its `focusable` prop, as on Android, from a
press too, as a selectable `GtkLabel` does. So does a `Text` that is a link, or has links in it, from the keyboard.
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

While a popover shows, a `Popover`'s or a `MenuButton`'s, the focus moves into it, to its first
focusable view, as GTK moves it into its popovers, and only moves through it. Escape closes it, and
gives the focus back to where it was.

## Focus from JavaScript

`ref.focus()` gives a view the focus, as Tab would, and `ref.blur()` takes it away, leaving the
window with no focus. Each is a command the view gets, as Android's views do:

- A view takes the focus only if it is `focusable`, as on the web. Where a component's GTK widget
  describes it, as a `GtkSwitch` describes a `Switch`, that widget takes it.
- `ref.blur()` takes the focus only from the view itself, or from its component's widget, not
  from a view inside it, as the web's `blur()` does.
- A `TextInput` keeps its own commands, which focus and blur its editor.

```tsx
const box = useRef<ComponentRef<typeof View>>(null);
<View ref={box} focusable onKeyDown={event => console.log(event.nativeEvent.key)} />;
box.current?.focus();
```

## Key events

`onKeyDown` and `onKeyUp` get the keys pressed and released while the view, or a GTK widget in it,
has the focus. The event goes to that view and bubbles up React's tree, as Android sends it:

- **`key`** is what the key types with the layout and the modifiers held, such as `a`, `A` with
  Shift, or `é`, or the web's name for a key that types nothing: `Enter`, `Tab`, `Escape`,
  `Backspace`, `ArrowLeft`, `Shift`, `Control`, `F1`. A key it has no name for is `Unidentified`.
- **`code`** is the physical key, whatever the layout, as the web names it for a standard
  keyboard: `KeyA`, `Digit1`, `Enter`, `ArrowLeft`, `ShiftLeft`, `Numpad1`.
- **`altKey`, `ctrlKey`, `metaKey` and `shiftKey`** say which modifiers are held, the key itself
  included, as on the web: Control's own key down has `ctrlKey`, its key up hasn't. `metaKey` is
  the Super key.
- **`repeat`** is true for the key downs a key held sends as it repeats.

Every key reaches the focused view before GTK's widgets handle it, as Android sends it before its
views: a `TextInput`'s view gets the keys typed in it, and Tab's key down goes to the view it
moves the focus from, its key up to the one it moves it to. Handling a key doesn't stop GTK
handling it, since the event reaches JavaScript after the fact. With no view focused, as when the
window's focus is on a GTK widget no view holds, or nowhere, no view gets the keys.

The host follows the keys of each surface views are in, a window or a popover, with a
`GtkEventControllerKey` in the capture phase, which sends them to the view of the window's focus
widget, while it is in that surface: the widget itself, or the view it is in. A popover's grab
keeps the keys typed in it from its window, so its own controller sends them.
`input/KeyEvents.cpp` maps GDK's keyvals to `key`, and the hardware keycodes, evdev's codes, to
`code`.

## Focus indicator

A view draws no focus indicator. React Native draws none on Android or iOS, where apps style a
focused view themselves, from `onFocus` and `onBlur`. The theme draws a ring only around its
own widget types, so a custom widget it does not know, as a view is, gets none either. GTK's
widgets in views keep their ring: a `Switch`'s and a `TextInput`'s editor show the theme's. So
does a view in a style of the theme that has one, as a `Card` is in libadwaita's `.card`.

## Testing

The scenarios press Tab, Shift+Tab, Return and Escape as a person does, with real input. The `Focus` screen lists the focus and blur
events of focusable views, written in another order than they are placed, with a view that is
not focusable, which a button gives the focus of assistive technologies, and a `Pressable`
that counts its presses, and keeps the focus as it becomes a link. The `Modal` screen keeps the focus in
a dialog, and closes it with Escape. The `Popovers` screen moves the focus into a popover with Tab, lists the
keys pressed in it, and gives the focus back to its button as Escape closes it. The `RightToLeft`
screen moves the focus from the right, laid out right to left. The `DropDowns` screen opens a drop-down
with Space and Return, chooses an item with the arrow keys, and gives the drop-down the focus back
as Escape closes it. The `WindowFocus` screen opens an alert from a focused
`TextInput` and from a focused button, and lists their focus events, with real input. The `KeyEvents` screen lists the key events of a focusable view and of
the focusable view in it, and of a `TextInput`, with buttons that focus and blur the views from
JavaScript.
