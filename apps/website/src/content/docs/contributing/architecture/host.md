---
title: The native host
description: How the host builds React Native's C++, mounts views as GTK widgets, and handles input, text, images and animations.
sidebar:
  order: 2
---

The host, in `packages/gtk/host`, runs React Native on GTK. It builds on ReactCommon, React
Native's C++ core, as Android and iOS do, and implements what is platform-specific, following
what they do in the same place. Upstream's Fantom test runner is the reference for building
React Native's C++ with CMake on Linux.

## Sources

The host's C++ is grouped by feature, as Android's `ReactAndroid` and iOS's `React` and
`Libraries` group theirs. Includes are written from `src`.

| Path | Contents |
| --- | --- |
| `include/rngtk` | The public API, which native packages build on |
| `src/app` | The application: its lifecycle (`Application.cpp`), its packages, the command line, what it shares with React Native (`HostContext.cpp`), the desktop's settings and the windows, and what they report to React Native |
| `src/runtime` | Runs React Native: the React host, its instances and surfaces, their native modules (`TurboModuleManager`), the JavaScript thread, the main thread and its loop, and timers |
| `src/CorePackage.cpp` | React Native's core components and the host's native modules, as a package |
| `src/mounting` | The mounting manager and its view registry, the view widget (`ViewWidget.cpp`) with its drawing, its hit testing and its surface's settling, and the component view factory, which keeps the components packages register |
| `src/components` | The component views of the core components |
| `src/modules` | The core native modules: the platform, the windows, the app's state, the color scheme, accessibility, the locale, Alert, Linking |
| `src/network`, `src/blob`, `src/images` | Networking and WebSockets, on the network thread; Blobs and FileReader; the image loader and its module |
| `src/input` | Touch and pointer input, and which view has the keyboard focus |
| `src/devsupport` | What only development builds have: Metro's connection, LogBox, the dev UI, the dev menu, and the input and screenshots development builds simulate |
| `platform` | GTK versions of React Native's platform-specific C++, laid out as ReactCommon's `platform/<name>` directories |
| `cmake` | Building React Native's C++, its dependencies and packages' codegen |

## Building React Native

`cmake/Dependencies.cmake`, with `cmake/third-party-archives.json`, does what upstream's Gradle tasks do: it downloads the pinned
third-party libraries and Hermes, prepares them, and runs codegen for React Native's own
specs. The host's `CMakeLists.txt` runs it for the gtk package's own, `RNGtkSpec`: the specs in
its JavaScript (`src/`) and its overrides, generated as an app's packages' are (`cli/codegen.js`),
again as they change. The libraries build with the CMake files ReactAndroid ships, or with the host's own in
`cmake/third-party`, for boost and folly, whose ReactAndroid files need the Android NDK.
`cmake/ReactNative.cmake` adds React Native's modules.

The host replaces some of ReactCommon's platform-specific parts with its own, in `platform`:
colors (`PlatformColor`'s theme colors), text layout, the image manager and the view props (which
add `focusable`).
Each replaces an upstream module with a target of the same name, which builds the module's
shared sources with the GTK ones. Upstream code itself is never changed.

React Native's C++ builds with Clang only, with `-Werror`. The host's own code compiles with
GTK's, GLib's and libsoup's version macros capped at the versions it requires, so it can use
neither newer nor deprecated API.

## The library and apps

The host is a library, `rngtk::host`. Its public API, in `include/rngtk`, is what
[native packages](/contributing/architecture/native-extensions/) build on: `Package`, with its components,
modules and application hooks, and `runHost`, which runs an `App`: its name, title and
application ID, from `app.json`, its packages, and its bundle. The built-in components use the
same API as packages. Everything in `src` is private.

The app is a `GtkApplication`, which `Application` runs as GTK's apps are: GApplication parses the whole command
line, with its own options, such as D-Bus activation's, and the host's (`Options.cpp`), which
development builds alone have, and reads them before it registers the application
(`handle-local-options`), so a second launch only activates the running app. The primary
instance sets up what the application has whatever its windows in `startup`: the name the
desktop and assistive technologies know it by (`g_set_application_name`) and the cookie jar.
It creates the main window and starts React Native in `activate`, or in `open` (the app handles
`G_APPLICATION_HANDLES_OPEN`), as it is launched with files and URLs, from its command line or
the desktop's `Open`, which GLib gives as URIs. `OpenedUrls`, in the context container, keeps
them for `Linking`, as iOS's `RCTLinkingManager` gets its launch's URL and its app delegate's: the
first the app launches with is the initial URL, which a reload keeps, and the others go to the
React instance's `LinkingModule` as `url` events, held until JavaScript first listens.

An app's build, the platform's CMake project for apps (`host/app`), builds the library, and
installs Hermes and JSI with the app. The repository's build, `CMakeLists.txt` at its root,
builds it with its apps, each with that project: the tests' app and the benchmarks' app.

## Threads

React Native runs JavaScript on a thread of its own, and calls the mounting manager there,
or on the main thread for synchronous commits. The JavaScript thread (`MessageThread`) runs a
GLib main loop on a main context of its own, as Android's runs a Looper and iOS's a run loop. The host touches GTK on the main thread only
(`runOnMainThread`). Transactions mount in the order they were committed: each commit goes
through the mounting manager's queue, and the main thread pulls its transaction from the
surface's mounting coordinator as it mounts it, as iOS's mounting manager does, so a commit on
either thread never mounts ahead of an earlier one. What mounted is reported to React Native's
mount hooks, such as `IntersectionObserver`'s, after the mount rather than in it, as Android and
iOS report it: in an idle, which never runs ahead of a frame GTK is due to paint, and for each
surface once.

React Native delivers events to JavaScript before each main loop iteration waits: each React
instance's event beat (`GtkEventBeat`) observes the main loop with a GLib source that GLib
prepares before it waits (`MainLoopObserver`), as iOS's observes its run loop. Nothing runs on
the frame clock while the app is idle, so an idle app does not wake up; animations use it only
while they run.

The requests React Native makes, for `fetch`, WebSockets and images, use libsoup on a thread
of their own (`NetworkThread`), as React Native waits for some requests on the main thread;
what blocks, such as reading the files a form uploads, runs on GLib's thread pool. The host's
own connections to Metro, for the bundle, Metro's messages and the debugger, run on the main
loop, asynchronously, as iOS's run on its main queue.

## The React instance

`ReactHost` runs React Native, as Android's `ReactHostImpl` and iOS's `RCTHost` do. It creates
the React instance: Hermes on its JavaScript thread, the timers, which are GLib timeouts on
the main loop, as Android runs them on its UI thread, Fabric's scheduler, and the native
modules, which its `TurboModuleManager` creates once each, as Android's and iOS's do: those
that belong to the instance, such as `SourceCode` and `DevSettings`, then the packages', the
host's own first (`CorePackage`), then React Native's defaults.

Each instance lays out in one direction, which `I18nUtil` decides as it starts, as Android's does:
right to left in a language GTK writes right to left (`gtk_get_locale_direction`), unless the app
has turned that off (`I18nManager.allowRTL`), or always, if the app forces it (`forceRTL`). The
React host gives the instance's surfaces that direction, and whether `left` and `right` swap in it
(`swapLeftAndRightInRTL`), and sets GTK's default direction to it, which GTK's widgets outside
views, such as dialogs and menus, take. What the app sets is kept in a key file in its data
directory, as Android keeps it in its shared preferences, for the next instance: a reload, or the
next launch.

In development builds, the app's JavaScript comes from Metro, with the bundle file as the
fallback, or from the bundle file; release builds run the bundle file only. The bundle
downloads in the background (`DevServerHelper`), so the window shows at once, with the loading
bar; surfaces started before the script runs wait for it. Metro's reload, React Native
DevTools and `DevSettings.reload` replace the instance on the main thread, and restart the
surfaces that were running. The replaced instance's JavaScript thread quits, and its scheduler,
whose event beat observes the main loop, is destroyed on the main thread, as iOS's surface
presenter destroys its own. The rest of the instance is destroyed on a thread of its own once
its JavaScript stops, so the window never waits for JavaScript, even JavaScript that never
returns. As the app ends, its JavaScript stops, and what is left of the instance goes with the
process, its surfaces still running, as with an app Android or iOS ends in the background: `runHost` ends the process with `quick_exit`, without destroying the static
objects a JavaScript thread may still use as it stops. The app ends once its last window has closed and nothing holds it
([the windows](#the-windows)). From Metro, the host also turns on Fast Refresh and connects the
debugger.

## Mounting

The mounting manager (`GtkMountingManager`) applies Fabric's mutations to GTK widgets, as
iOS's `RCTMountingManager` does: each view is a widget (`RngtkView`), created on Create; on
Insert it gets its props, state and layout, and is mounted in its parent; an update applies
only what changed. It keeps each view in its view registry (`ComponentViewRegistry`, as iOS's
`RCTComponentViewRegistry`): its widget, its component view, whether that observes its
surface's transactions, and what the view was last updated with. The manager applies what every view has: its frame, direction, style,
transform, opacity, cursor, pointer events and focusability, and, once the component view has applied
its own, how assistive technologies read it (`ViewAccessibility`, described in
[accessibility](/contributing/architecture/accessibility/)). A view draws again only when its style
changes, not on each frame of a native animation that moves it. It keeps no code for any one
component. A view's widget takes its layout's direction, as Android and iOS give each view
theirs, so GTK mirrors the widgets in it and moves the keyboard focus through it in that order. A
GTK widget takes no direction from its parent, so the view gives its native child its own.
Each React instance's scheduler reaches it through a scheduler delegate
(`GtkSchedulerDelegate`), as Android's Fabric binding does: committed transactions go to the
manager's queue, and the commands JavaScript sends to views run on the main thread.

The view widget draws its view with GSK, one function per layer in `ViewDrawing.cpp`, as
Android draws views with separate drawables: outer shadows, background, inset shadows, the
component's content, the children, then the border. It places its children at the frames
Yoga computed, with their transforms, which are built from React Native's transform
operations, CSS's transform functions as GSK's are, so GSK knows 2D transforms as such. It
skips a child whose `backfaceVisibility` is `hidden` while its transform turns its back to the
viewer, as CSS decides it. The parent decides, rather than the child, as GTK redraws only the
parent when a child's transform changes, reusing what the child drew. As
GTK's containers do, it measures each widget it allocates first, and never allocates one less
than its minimum size: a GTK widget it shows, such as a header bar, takes at least the size
it needs.

A `PlatformColor` is a color like any other: a `Color` stays 32 bits, with one range that stands for
a theme color, by its index, in `platform/`'s `HostPlatformColor.h`. Parsing props gives a new name
its index, and reading a color's components gives its current value, on any thread.
`ThemeColors.cpp` gives each its value on the main thread from the app's theme (`Theme.h`): tables
generated from GTK's own stylesheets (`GtkTheme.generated.h`), or a package's, such as libadwaita's,
in the variant GTK's settings give, light or dark, with high contrast or not. It reads them again
when GTK's settings or a package say the theme changed. Then the mounting manager
gives every view its style again, and calls each component view's `themeColorsChanged` for what it
copied into a widget or a layout.

### Component views

Packages register their components in a `ComponentRegistry`, which the component view factory
(`ComponentViewFactory`, as iOS's `RCTComponentViewFactory`) implements: a descriptor for the
shadow tree and, when a plain view is not enough, a `ComponentView`, the counterpart of iOS's component views and
Android's view managers. It gets each mount's changes as iOS's do: `updateProps`,
`updateState` and `updateLayoutMetrics` with the old values, then `finalizeUpdates`. The base
class keeps the props, event emitter and layout metrics. A component no package registers gets
React Native's `UnimplementedView` descriptor under its own name, which the factory adds as React
Native first asks for it, and `UnimplementedViewComponentView` as its view, as on iOS. A
component view:

- adds its content to its view: a GTK widget (`setViewNativeChild`), which fills the view
  inside its border and padding, or its own drawing (`snapshotContent`, as iOS's
  `drawRect`);
- runs the commands JavaScript dispatches (`handleCommand`);
- decides where React children go (`mountChild`), as ScrollView puts its content in its
  viewport;
- picks where a touch's events go (`touchEventEmitterAtPoint`), as a paragraph sends them to
  the nested Text under the pointer;
- learns of each transaction that mounts in its surface, before and after its mutations,
  when it also derives from `MountingTransactionObserving`, iOS's
  `RCTMountingTransactionObserving`, as a navigation view applies its children's changes to
  its stack at once.

React Native's core components are a package of their own (`CorePackage.cpp`), which every app
links first, as Android's apps list `MainReactPackage`:

- **Text** is measured and drawn with the same Pango layout
  (`TextLayoutManager::createLayout`), so measurement and drawing cannot disagree. Text that sets
  no `fontFamily` is in the desktop's interface font, the family of GTK's `gtk-font-name`, and
  renders as GTK renders its widgets' text, from the Pango context GTK makes for the window.
  `DesktopSettings` follows them as the desktop changes them, and as fonts are installed or
  removed, which GTK reloads. Each change has another revision, which the text caches' keys
  take, so what was measured with the old fonts ages out. Android and iOS never change fonts
  while an app runs, so nothing React Native lays out with says they changed, and Yoga keeps
  what each node measured: from a change on, each commit marks the nodes laid out with other
  fonts dirty, in clones (`TextFontsCommitHook`), as upstream does nodes laid out with another
  font scale, until React has replaced its own; each surface commits its tree as it is to start
  (`ReactHost::remeasureSurface`), and text views lay their text out again. Its view is a
  widget of its own type (`RngtkParagraphView`), which is what GTK's accessible text interfaces and
  key bindings ask of a widget, and whose CSS node is a `label`, which themes style selections in.
  Lines align as iOS's `RCTResolveTextAlignment` places them: the natural alignment, start and
  end follow the view's direction, and left and right swap right to left. Each paragraph's
  direction comes from its text, and the Pango contexts have none of their own (neutral), so Pango
  never swaps the alignment of a paragraph in the other direction.
  With `selectable` (or `userSelect`), its text selects as a selectable `GtkLabel`'s does: by
  dragging, a double click for a word and a triple click for all of it, Shift and the arrow keys,
  and the secondary button or Menu key for a menu. What is selected goes to the primary clipboard,
  and Ctrl+C copies it. A press stays React Native's until it selects something, so a link in the
  text still takes a click. A finger scrolls what is around the text, and a double tap selects. The
  selection is a child widget with the `selection` CSS node, drawn clipped to the selected text, in
  the theme's style, which also shows whether the text has the focus. The cursor is a pointer over
  a link, and a text cursor over text that can be selected, unless the `cursor` prop sets one.
- **Image** follows Fabric's design, as on iOS: the shadow node picks a source and asks the
  image manager, which loads it with the host's image loader (`ImageLoader.cpp`), over
  libsoup, and decodes it with glycin, in a sandbox. `ImageComponentView` follows the request
  in the node's state, sends the load events and draws the texture. The same loader serves
  `Image.getSize` and `prefetch`. React Native finds a bundle's assets next to the script the
  host reports, in iOS's layout.
- **ScrollView** is a `GtkScrolledWindow` in the view, with the content in its
  `GtkViewport`, so it scrolls as the rest of GTK does. The shadow tree says how large the
  content is: GTK knows only once it has allocated the viewport, so what scrolls in the frame a
  transaction mounts in, as `scrollToEnd` and `maintainVisibleContentPosition` do, first gives
  the scrolled window the content's size. `scrollEnabled={false}` is GTK's `GTK_POLICY_NEVER`,
  which leaves the user's scrolling to the view's parents. The content asks for no minimum size,
  so that policy doesn't grow the scrolled window to it. `horizontal`, which iOS's view config
  leaves out as iOS takes the direction from the content's size, is sent on gtk, as the scrolled
  window shows the scrollbar of the way it scrolls.
  With the desktop's overlay scrollbars off, GTK's scrollbar takes room beside the content,
  which React Native's layout must leave it. The host measures that room, as it reads GTK's
  other settings, into `DesktopSettings`. The host's own `ScrollViewShadowNode` replaces React
  Native's to add it to the border on the scrollbar's side, where CSS puts a scrollbar's gutter,
  from its state, which starts from the desktop settings', and which the component view updates
  as the setting changes.
  The scrolled window fills the view inside the border it draws, so the content scrolls within
  the border, as Android clips it to the padding box, and the scrollbar shows in its room, inside
  the scrolled window. The content's size and the page the component view scrolls by are
  measured inside both.
  An inverted list flips its ScrollView, then each row back, as on every platform. GTK would
  take its input the wrong way round in a flipped widget, so the flip goes on the content, in a
  `GtkFixed` in the viewport (`showsTransformItself`): to GTK, it is a plain list, with its
  scrollbar, wheel, keys and touch going the way they look. Its offsets still count from the
  newest, as React Native's do, the other way from the scrolled window's.
  Right to left, Yoga lays the content out from the right, and a horizontal scroll view starts at
  its right end: as its content changes size, it keeps the offset from the end, as Android keeps
  the distance to the content's right edge, unless `maintainVisibleContentPosition` keeps its
  views in place. Its offsets count from the left, as Android's do and `VirtualizedList`
  expects, and so does its scrollbar, whose range GTK would mirror. Content that fits is at the
  right. GTK puts a vertical one's
  scrollbar on the left, where the shadow node leaves it room.
- **TextInput** uses upstream's iOS flavor, which is plain C++, and follows the iOS
  implementation's event counting (`RCTTextInputComponentView.mm`). As there, it sends
  `onContentSizeChange` when a new layout changes the size of its text, or of its placeholder
  while it is empty, measured as its shadow node measures them. Its editor is a `GtkText`
  or a `GtkTextView` behind one interface, as iOS's `RCTBackedTextInputViewProtocol`. Its text's
  color is the widget's, through CSS, so the theme's style for selected text applies. GTK's own
  theme styles a `GtkText`'s selection only in a `GtkEntry`, so the host adds a rule for it below
  every theme. The `Text` nested in it keeps its style, and the editor gives the state its text
  in fragments, as iOS's attributed string does. A `GtkTextView` styles text with tags, which move
  with it: each character has one, the base style's or its fragment's, which keeps its text
  attributes. A
  `GtkText`'s attributes keep their places as its text changes, so its editor keeps the runs of
  styles itself, changes them as the text changes, and styles the text from them after each
  change. Inserted text, pasted text included, which is plain, takes the style of the text
  before it, or at the start, after it, as on Android and iOS. Undone and redone text too:
  GTK's undo history keeps text only, so a restyle from JavaScript clears it, as new text does,
  and undoing never removes or restores text past it. `undoEnabled`, GTK's own prop, turns the
  history off, for an app that keeps its own. Its props are the platform's
  (`host/platform/react/renderer/components/iostextinput`): iOS's traits and `undoEnabled`, in
  place of iOS's props, which can't be extended. A `GtkText` keeps its undo and redo actions enabled without a
  history, and they take their keys, so its editor turns them off too, as a `GtkTextView` does
  itself. A `GtkText` moves its cursor before it reports a change, so its editor reports the
  selection after the change, as the multiline one does.
- **Switch** has a shadow node of its own, as Android's and iOS's do, which GTK sizes
  (`SizedByGtkLeafShadowNode`): it measures as its `GtkSwitch`, as GTK measures it where it is.
  **ActivityIndicator** uses the codegen one;
  their views drive a `GtkSwitch` and libadwaita's `AdwSpinner`, styled through `WidgetStyle.h`.
  An `AdwSpinner` spins whenever it shows, so a stopped indicator that still shows
  (`hidesWhenStopped={false}`) draws the spinner's paintable, standing still, without a widget
  to animate it. GTK's own widgets, such as `Button`, `ListBox` and `Svg`, which React Native has
  no counterpart for, are the widgets package's, built on the host's public API as any package's
  components are.
- **Modal** follows iOS's component view, in the window: its children go in a layer over the
  surface (`showSurfaceLayer`), laid out at the window's size, which the shadow node takes
  from its state. While the layer shows, only it takes touches, the pointer and the keyboard
  focus. It slides or fades in and out on the frame clock, unless the desktop reduces motion
  or turns animations off, then sends `onShow`, or `onDismiss`, which `Modal.js` waits for to unmount
  it, as it does on iOS (a patch). Escape sends `onRequestClose`, as Android's back button
  does.

Hit testing (`ViewHitTesting.cpp`, as Android's `TouchTargetHelper`) finds views inside any GTK widget a component adds, such as a ScrollView's
viewport, and maps points with `gtk_widget_compute_point`, so it follows transforms and
scrolling. GTK's own picking, which finds the widget that gets a GTK widget's events, follows
`pointerEvents` too: GTK doesn't target a view with `none`, nor anything in it, and finds
the widgets in a view with `box-none`, but not the view, whose `contains` answers false.
So a `GtkButton` under an overlay gets its clicks.

## Input

Presses become React Native's touch events (`SurfaceTouchHandler`) and pointer events
(`SurfacePointerHandler`, as iOS's `RCTSurfacePointerHandler`): down, up, cancel, move, leave,
and click when the primary button is released over the pressed view or an ancestor. Their
press gestures are grouped, so both see every press, as iOS's recognizers do, and run in GTK's
capture phase, so the surface sees a press before the widgets under it, as a root view does on
Android and iOS. They leave each press to GTK's widgets in the surface, which take it by claiming it, as a header bar does to
drag the window and a scrolled window to scroll by touch: React Native's touch is then
cancelled, as a native view intercepting a touch cancels it on Android. GTK denies the surface's
gestures then, as they ran first, which ends them, so their end handlers check for it.

GTK's widgets that take presses claim them, and the widgets around them act only on presses none
claimed: a header bar's window handle on a double click, an activatable list row on a click. A
view that handles clicks takes part in that as a `GtkButton` does (`setViewHandlesClicks`): the
views of all of React Native's press APIs (`Pressable`, the touchables, `Text` with `onPress`)
have `onClick`, which Fabric gives the host with the view's props, and a click gesture of the
view's own, in the bubble phase, claims each press on release, once GTK's widgets in the view
have had it and a scroll or a drag would have claimed it. That cancels the gestures of the
widgets around it: a row holding a `Pressable` doesn't activate as well, and a header bar doesn't
count two quick clicks on one as its own double click. A disabled view (`accessibilityState`)
claims none, as an insensitive `GtkButton` takes none. While its press lasts, the view is `:active`,
as a `GtkButton` is, which the theme shows for a view in one of its styles, as a `Card` is in
libadwaita's `.card`. React Native derives enter, leave, over and out from these, and `Pressable` hovers with pointer events (the
`shouldPressibilityUseW3CPointerEventsForHover` feature flag). Keyboard focus is described in
[its own page](/contributing/architecture/focus/).

## Animations

`Animated`'s native driver is React Native's C++ Animated, with new animated nodes for each React
instance, as a reload replaces the UI manager they update. It runs on the scheduler's shared
animation backend, as on Android and iOS. Its frames come from the React host's
`GtkAnimationChoreographer`, a tick callback on the active window (`FrameCallback`), added
while an animation runs and removed when it ends, which moves to the window that becomes active
as that one hides. On each frame, the backend applies the values that only change how views draw
as direct prop updates (`synchronouslyUpdateViewOnUIThread`), and commits those that change
layout, which mount in the same frame.

`LayoutAnimation` is React Native's driver (`LayoutAnimationDriver`), as on Android and iOS: the
React host gives it to each instance's scheduler, and sets it on each surface's mounting
coordinator as the surface starts, so the transactions the main thread pulls go through it. While
an animation runs, the scheduler's animation tick runs on each frame of the active window, as
Animated's frames do, and commits the frame's views; the driver says when its animations start
and end, as it pulls a transaction.

## The windows

Each window is an `AppWindow`, with a surface of its own, its root component's: the main
window's, the app's main component, and those JavaScript opens (`AppWindow.open`). Each
surface, the windows' and, in development builds, LogBox's, is a `ReactSurface`, as iOS's
`RCTFabricSurface` and Android's `ReactSurfaceImpl` are: its view, the input on it, and its
layout at its window's size, which it follows while it runs. Their root tags are 1 for the
main window, then 21, 31 and on, beside LogBox's 11. A new size commits as the surface settles,
once GTK has allocated the window, then the views take the frames of that size in the same
frame: see [layout](/contributing/architecture/native-extensions/#layout). A surface starts once its window
shows, so the size it opens at reaches it before React's first commit. Layout uses the window
surface's fractional scale, and runs again when it changes. Each window has a
`GtkWindowGroup` of its own, so a modal dialog, which joins its parent's, blocks only that
window.

`Windows`, in the context container, holds each window's `WindowState`, what is its own: its
size and the screen's, its scale, its focus and visibility, whether it is maximized or full
screen, and whether it has a title bar, with the windows in the order they last had the focus. The active window is the first
that shows, or the first. `DesktopSettings` holds what GTK's settings give the whole app: the
color scheme, the accessibility settings, the room scrollbars take, the font scale from GTK's
text scaling, and the fonts. `GtkSettingsWatch` keeps it current. `useWindowDimensions` reads
its caller's window, by its root tag; `Dimensions` and `PixelRatio`, which have none, report the
active window's state, with the desktop's font scale, as iOS reports its key scene's, and a
surface lays out with its window's scale and the desktop's font scale. `AppState` reports the
most active of the windows: `active` if one has the focus, `inactive` if one shows, and
`background` otherwise, once GTK has handled what changed them together, so that the app stays
active as the focus moves from one window to another. As memory runs low, the host does what iOS
does on a memory warning (`MemoryWarnings`): `AppState` sends `memoryWarning`, the image cache
empties, and JavaScript collects its garbage. GLib's memory monitor gives the warnings: from
low-memory-monitor, or its portal in a sandbox, or else from the kernel's memory pressure. LogBox
and the development menu show over the active window, and move with it. `Appearance` reports
GTK's color scheme, and sets it through libadwaita's style manager, so the widgets follow the
app's.

A window opens at the size the app gives (`App::windowSize`), or the size JavaScript opens it
at, and its minimum size is the app's too (`minimumWindowSize`), as libadwaita's apps set
theirs: the surface's root view measures as nothing, as React Native's layout has no minimum
size.

The application is an `AdwApplication`, which initializes libadwaita as it starts: its stylesheet,
its style manager, and the desktop's accent color. Each window is an `AdwApplicationWindow`.
A window with a title bar (`App::windowTitleBar`, or what JavaScript opens it with) has an
`AdwToolbarView` for its content: the title bar, an `AdwHeaderBar` with the window's title, as
its top bar, hidden while the window is full screen, as GTK hides a window's own title bar
then, and the surface below it. A window without one shows the surface alone, and the app shows
its own header bars, as libadwaita's apps do. The window has one or not from when it is
created, so its first frame already shows the window the app asked for.

An app whose `app.json` names a component for new windows
(`App::newWindow`) has the `app.new-window` action, which GNOME Shell's "New Window"
activates; one without declares a single main window in its launcher (`SingleMainWindow`).
Launched again, the app presents its active window.

A window that isn't the last closes at once: it hides, its surface stops, and once the views
that stopping removes have gone (`removeSurfaceView`, after the transactions committed before),
the window goes. The last window closes as an app on Android and iOS goes to the background
before it ends, where React Native's apps save what they must. It hides, so `AppState` reports
`background`, and leaves the application, which the host holds until JavaScript has run what was
queued as the window closed, `AppState`'s handlers among it, and the background tasks native
modules begin for the work those start, such as writing a file, have ended (`BackgroundTask`, as
iOS's), or for 30 seconds at most, as iOS gives its own. A task ends once JavaScript has run
what its work queued, such as the handlers of the promise it settled, which may begin more. The
app then ends, unless a package holds it to run on. Launched again before it ends, the app
shows the same window and goes on; if JavaScript opens another window by then, the closed one
goes, and the app goes on with the new one.

The session ends the app, at logout or shutdown, as the desktop's portal tells GTK: first that
it is about to end, GtkApplication's `query-end`, then that it ends, which GTK quits the app
at. At `query-end`, the app goes to the `background` with its windows still shown, and the host
holds logout off, as GTK has apps do, until it has done the same. If the session goes on, the
app comes back.

### A resize during a commit

If the window's size changes while React commits, the root view can take the new size while the
views in it keep the previous one, until a later commit lays them out again. It takes a large
update and a resize at the same moment, as when many views render again during a drag, and the
window's first size is not affected. React Native tries a commit again when another one, here the
new size, lands during it. The children it tries again with were already laid out at the old size
by the failed attempt, and are no longer dirty, so layout skips them.

## Native modules

The host's modules are in its core package, `CorePackage.cpp`, by name, as iOS lists its core
modules, and in the folders of their features. Where upstream's JavaScript takes its Android path on
`gtk`, as `Image` and `fetch` do, the host implements Android's spec, and where it takes its
iOS path, as `Linking`, `Alert` and `AccessibilityInfo` do, iOS's. Dialogs and launchers take
the app's window as their parent. `Alert`'s module reads iOS's arguments, and shows them in
libadwaita's alert dialog (`src/modules/AlertDialog.h`).

The networking modules follow Android's, with libsoup, on one session that opens up to 6 connections
to a host, as browsers do. A request gives its connection back as soon as it ends:

- `Networking`, for `fetch` and `XMLHttpRequest`, decodes text in the charset its response
  gives, sends form data with files, reads `file:` and `data:` URIs, and keeps cookies in the
  app's data directory across runs, as Android and iOS keep them;
- `WebSocket` sends the subprotocols and headers JavaScript gives, and the URL's Origin
  unless they include one, and passes binary messages both ways;
- `ImageLoader`, for `Image.getSize`, `prefetch` and `queryCache`, loads with the image
  loader `Image` components use, and its memory cache;
- `BlobModule` and `FileReader` keep JavaScript's Blobs in the host's blob store
  (`BlobStore`), which `fetch`'s responses are, as on Android: requests send them, WebSockets
  whose `binaryType` is `'blob'` receive them, and requests and images read them by the URLs
  `URL.createObjectURL` gives. A Blob's bytes go when JavaScript collects its Blob object, as
  Android's `BlobCollector` releases them.

`Networking` and `WebSocket` report their HTTP requests and connections to ReactCommon's
`NetworkReporter`, as Android's do, by the request ID JavaScript gives with the stack that sent
them: the requests feed `PerformanceObserver`'s resource timings, and, while DevTools inspects
the network, its Network panel, with the bodies requests send as text, the responses' bodies and
the WebSockets' messages.

The session keeps responses in a disk cache, `http-cache` in the app's cache directory, as
Android's OkHttp and iOS's `NSURLCache` keep theirs, for requests and images alike
(`HttpCache.cpp`): libsoup's `SoupCache`, at its 50 MB, which Android's caches for HTTP and for
images come to together. It keeps what a response's headers let it, and revalidates what they
say to, but not a response that varies by a request header other than `Accept-Encoding`, as
libsoup keeps one response for a URL whatever the request. It writes its index once requests
pause, as the app may end at any time.

Each module gets its React instance's `ReactContext`, as Android's get their
`ReactApplicationContext`: its JavaScript, what the host shares in its context container, such
as the windows and the Blobs, and its other modules, as `BlobModule` sends on its
instance's WebSocket module.

## Development builds

What only helps while developing is in development (Debug) builds only, as iOS keeps it to
`RCT_DEV` and Android to debug builds. The React host does it through one interface, its
`DevSupportManager`, as Android's does: development builds compile the one that does it
(`DebugDevSupportManager.cpp`), and release builds one that does nothing
(`ReleaseDevSupportManager.cpp`), as Android's `ReleaseDevSupportManager`, so the rest of the
host has no code for either. It gives the React host Metro's script, each React instance its
development modules, such as LogBox's, and DevTools its target, and reloads the host as Metro,
DevTools and `DevSettings.reload` ask. What it does:

- Metro's connections, as Android's `DevServerHelper` makes them: loading from Metro, Metro's
  messages, which reload the app (`PackagerConnection`, as Android's `JSPackagerClient`), and
  its inspector proxy, which connects React Native DevTools, with ReactCommon's and Hermes'
  debugger support, which their builds also keep to debug builds;
- the app's target for DevTools (`ReactHostInspectorTarget`, as Android's), while the app runs
  from Metro: the app's page, which DevTools reloads, and pauses with a bar over the app, and
  the frames its Performance panel records (`FrameTimingsObserver`, as Android's): each frame
  the active window's frame clock draws, with a screenshot of the window, at one pixel to a
  point, encoded as JPEG by glycin. It only listens to the clock, which stays idle while nothing
  draws, and records frames from the main loop, as the inspector starts recording while it
  holds the lock that recording a frame takes;
- what React Native shows over the app: LogBox, in a surface of its own, which runs while
  LogBox shows, and goes with the React instance that showed it (`LogBoxSurface`, as
  Android's `LogBoxDialogSurfaceDelegate`), and the dev UI: bars in GTK's on-screen display
  style, for `DevLoadingView`'s messages, with Reload and Close for one with a dismiss button,
  and while DevTools pauses the app (`DevUI`);
- the dev menu (`DevMenu`), GTK's popover menu, from the active window's surface view, which
  Metro's `devMenu` and Ctrl+M open. GTK runs the window's newest controller first, so the
  menu's shortcut leaves the key to the window's other shortcuts that take it, such as the
  app's own window-wide ones. `DevMenu.show` opens it too. Its settings are the manager's,
  which the `DevSettings` module, in every development build, also sets: the Element
  Inspector, shown by the event `AppContainer` listens for, until the instance goes, as do the
  items the app adds; and Fast Refresh, through `HMRClient`, for the rest of the run;
- the [development aids](/contributing/testing/#development-aids) the tests use.

Release builds run the app's bundle. As on Android and iOS, they still have the `DevSettings`
and `DevMenu` modules, which do nothing, and an uncaught JavaScript error ends the app, which a development
build shows in LogBox. The command line is the only other place the builds differ
(`Options.cpp`): a release build takes no options of its own.
