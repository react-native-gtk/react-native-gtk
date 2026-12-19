---
title: Accessibility
description: How views describe themselves to screen readers and other assistive technologies, and what React Native's accessibility API maps to.
sidebar:
  order: 5
---

Assistive technologies, such as the Orca screen reader, read an app through GTK's
accessibility API: each widget is an accessible object with a role, a name, a description,
states and a value. GTK presents them to the desktop's assistive technologies over AT-SPI, or
through AccessKit where GTK is built with it, so describing views with GTK's API reaches them
all. Each React Native view is a widget, so it is one of these objects, which the host
describes from React Native's accessibility props, as Android's `ReactAccessibilityDelegate`
and iOS's component views describe theirs.

## Roles

`role` sets a view's role, or `accessibilityRole` without it, as on Android and iOS: `button`,
`checkbox`, `heading`, `link`, `slider`, `switch`, `tab`, and the rest of ARIA's roles that
GTK has. A role GTK lacks, such as `complementary`, and `none` and `presentation`, leave a
plain container, as ARIA's generic. Without a role, a view is a plain container, unless its
component has a role of its own (a `Text` is a label, an `Image` with `alt` an image), or it is
`accessible` or has a label, which makes it a group, which assistive technologies read.
`importantForAccessibility="no"` keeps a view a plain container; its children still count.

GTK sets a widget's role only while it is out of a window, so a view whose role changes once
it shows leaves its parent and comes back, keeping the keyboard focus.

## Names

A view's name is its `accessibilityLabel` (`aria-label`), or its component's content, as a
`Text`'s text. An `accessible` view without a label takes its content's, as on iOS: the names
of the views in it, without the hidden ones, separated by commas, so a `Pressable` with a
`Text` in it is a button named by its text. The views in it stay in the tree, as a GTK
button's label does. `aria-labelledby` (`accessibilityLabelledBy`) names a view by the views
whose `nativeID` it lists, which GTK reads their names from; a `TextInput` takes it too.

A GTK widget that names itself, as an avatar does after its text, or says what labels it, as a
button says its label does, keeps that until the view gets a name of its own, which replaces it,
as GTK reads what labels a widget before its label.

`accessibilityHint` is the view's description.

A view's `tooltip` is on the widget that describes it, which GTK names and describes from it last,
as ARIA's name computation reads a tooltip: it names a widget that has no other name, as a button
with an icon alone, and describes one without a description, unless it is its name. So
`accessibilityLabel` and `accessibilityHint` keep their place over it. A view with a tooltip
keeps its widget, with its children in it (`HostPlatformViewTraitsInitializer`), as one with a
`cursor` does, because GTK shows the tooltip of the widget under the pointer or of a widget it is in.

## States, values and actions

- `accessibilityState` (`aria-disabled`, `aria-selected`, `aria-busy`, `aria-expanded`,
  `aria-checked`) sets GTK's states; checked is pressed for a toggle button, as in ARIA.
- `accessibilityValue` (`aria-valuemin`, `aria-valuemax`, `aria-valuenow`,
  `aria-valuetext`) sets the value, as of a slider. GTK presents a value's minimum, maximum and
  current value only for a widget type that implements `GtkAccessibleRange`, which it expects
  of sliders, progress bars, scrollbars, spin buttons and meters. A view created with one of
  those roles and a value with all three gets such a type (`accessibleViewType`). A view given
  them later keeps its type and presents only the value's text.
- `accessibilityActions` become actions of the view's widget, which GTK lists to assistive
  technologies as `view.<name>`; performing one sends `onAccessibilityAction`. A focusable
  view, or a `Text` that is a link, also has `view.activate`, which activates it as Enter does,
  unless it lists activate itself, as on Android.
- `aria-hidden`, `importantForAccessibility="no-hide-descendants"` and
  `accessibilityElementsHidden` hide a view and everything in it, in whatever GTK widget
  holds it.

## Components

A component that shows a GTK widget lets the widget describe itself, with the role, state and
value GTK gives it, and takes the view's label and description: a `Switch` is a `GtkSwitch`, a
`TextInput` a text box, with its placeholder, an `ActivityIndicator` an `AdwSpinner`, and a
`DropDown` a combo box, with the chosen item's label in it. GTK names a drop-down by its chosen
item until its view gets a label.
That widget, rather than the view, takes the keyboard focus. Component views choose this in
`accessibilityElement`, and their role and text in `accessibleRole` and
`accessibilityText` ([component views](/contributing/architecture/native-extensions/#component-views)).

A `Text`'s view is a widget of a type of its own, which implements `GtkAccessibleText` and
`GtkAccessibleHypertext`, so assistive technologies read its text by character, word, sentence and
line, with where each is on the screen, and follow its caret and selection. A nested `Text` with
the link role, which `Text` gives those that can be pressed, is a link in it, which the keyboard
reaches. React Native's links have no address, so a link's URI is empty.

While a `Modal` shows, its layer is a modal dialog, and the views it covers are hidden from
assistive technologies, as from the keyboard. A popover, a `Popover`'s or a `MenuButton`'s, is a dialog named by
what it points at; a `MenuButton` is named by its title, rather than by what it holds, which
includes its popover while it shows.

## Announcements

A live region (`accessibilityLiveRegion`, `aria-live`) announces its name when it changes, as
on Android: politely, or at once when assertive. `AccessibilityInfo.announceForAccessibility`
announces a text. The window announces both: GTK describes it as soon as an assistive
technology connects, while it describes a view only once one has looked at it.

## AccessibilityInfo

Upstream's JavaScript takes its iOS path on `gtk`, so the host implements iOS's
`AccessibilityManager`, with events as the settings change:

| API | On GTK |
| --- | --- |
| `isScreenReaderEnabled`, `screenReaderChanged` | AT-SPI's status (`org.a11y.Status`), which the desktop sets while Orca runs |
| `isReduceMotionEnabled`, `reduceMotionChanged` | GTK's reduced motion preference, or its animations turned off |
| `isDarkerSystemColorsEnabled`, `darkerSystemColorsChanged` | GTK's contrast preference, more contrast |
| `announceForAccessibility`, `announceForAccessibilityWithOptions` | An announcement, with its priority |
| `setAccessibilityFocus`, `sendAccessibilityEvent` with focus | The keyboard focus, which assistive technologies follow. A view that does not take it, such as a heading, takes it until it loses it, without a Tab stop |
| Bold text, grayscale, inverted colors, reduced transparency | Off: GTK has no such settings |

## Testing

The screenshot tests and `drive-gtk` save the [accessibility tree](/contributing/testing/#development-aids)
as assistive technologies read it over AT-SPI, from a process of their own, with what the app
announced. The
`Accessibility` screen covers roles, names from content, labels, states, values, actions,
hidden views, live regions, announcements and `AccessibilityInfo`; the Controls, `DropDowns`,
`TextInput`, `TextSelection` and `Modal` scenarios check their components' trees too.
