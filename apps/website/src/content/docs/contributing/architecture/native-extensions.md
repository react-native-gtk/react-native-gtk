---
title: Native extensions
description: How packages add native components, modules and application changes, from libadwaita to GStreamer.
sidebar:
  order: 3
---

How packages other than the platform add native code to a React Native GTK app: components,
native modules and changes to the application itself. The first such package is
`@react-native-gtk/adwaita`, for GNOME apps built with libadwaita; later ones are third-party
native modules and the Expo-like tooling.

## Adwaita

Adwaita support is a package on top of the GTK platform, as Expo UI is on top of React Native
for iOS and Android. The `gtk` platform renders React Native's core components;
`@react-native-gtk/adwaita` adds Adwaita's components and turns the app into an Adwaita app:
`AdwApplication` (which loads libadwaita's stylesheet, so the core components' GTK widgets look
Adwaita too), an `AdwApplicationWindow`, and the style manager's color scheme and accent color.
What it needs from the platform, a way to add components and modules and to change how the
application and window are made, is what every native package needs, so it proves the
extension API. Apps that do not want the GNOME look never load libadwaita.

## What a native package contains

```
packages/adwaita/
  package.json              codegenConfig: the specs of its components and modules
  react-native.config.js    dependency.platforms.gtk: how to build and register it
  src/                      JavaScript: specs (codegenNativeComponent, TurboModule) and wrappers
  gtk/
    CMakeLists.txt          a library target, linking rngtk::host
    AdwaitaPackage.cpp      the package: registers everything below
    ...                     component views and modules, in C++
```

The JavaScript side is the same as for iOS and Android: specs written with
`codegenNativeComponent` and `TurboModuleRegistry`, which React Native's codegen turns into C++
props, event emitters, shadow nodes, component descriptors and module specs. Android already
uses that C++ output; the GTK platform uses it too.

## The extension API

The host is a library, `rngtk::host`, with public headers under `rngtk/`. A package
implements one interface:

```cpp
namespace rngtk {

class Package {
 public:
  virtual ~Package() = default;

  // Component descriptors for the shadow tree, and the views that show the
  // components in GTK.
  virtual void registerComponents(ComponentRegistry& registry) {}

  // The native module `name` for a React instance, as Android's packages'
  // getModule: the instance's ReactContext gives its JavaScript, what the
  // host shares, and its other modules.
  virtual std::shared_ptr<facebook::react::TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) {
    return nullptr;
  }

  // Changes to the application: see "Application hooks".
  virtual void configureApplication(ApplicationConfig& config) {}

  // Hands the package the application, for GTK's own signals: see the same.
  virtual void applicationCreated(GtkApplication* application) {}
};

} // namespace rngtk
```

### Component views

Each component shows its instances with one interface, the GTK counterpart of iOS's
`RCTComponentViewProtocol` and Android's `ViewManager`. A mount passes it what changed, as
iOS's mounting manager does: every part when the view is inserted, and only the changed ones
when it is updated, each with its old value, then `finalizeUpdates` once. The base class keeps
the props, event emitter and layout metrics, as iOS's `RCTViewComponentView` does, so a
component keeps only what is its own, such as the state it follows:

```cpp
class ComponentView {
 public:
  virtual ~ComponentView() = default;
  // The commands JavaScript dispatches to the view. By default, focus and
  // blur, which ref.focus() and ref.blur() send every view: an override hands
  // the commands it doesn't know to this.
  virtual void handleCommand(const std::string& name, const folly::dynamic& args);

  // Where the component's React children go, as iOS's
  // mountChildComponentView and Android's ViewGroupManager decide. By default
  // they go in the component's RngtkView, at the frames React Native
  // computed. A container widget overrides them to put children in its own
  // slots: a GtkPaned's panes, an AdwNavigationView's pages.
  virtual void mountChild(RngtkView* child, int index);
  virtual void unmountChild(RngtkView* child, int index);

  // What a focused view's activation, as Enter's, sends its click to, as a
  // paragraph sends it to the link the keyboard is on.
  virtual EventEmitter::Shared activationEventEmitter() const;
  // Whether the view takes the keyboard focus whatever its focusable prop, as
  // text that can be selected does.
  virtual bool takesKeyboardFocus() const;

  // What describes the view to assistive technologies, as iOS's
  // accessibilityElement: the view, or a GTK widget the component shows, such
  // as a GtkSwitch, which describes its own role and state.
  virtual GtkAccessible* accessibilityElement() const;
  // A theme color changed (PlatformColor): the component shows the new values of
  // what it copied into a widget or a layout.
  virtual void themeColorsChanged();
  // The view's role without a role prop, and its content as text, which
  // names it and the accessible views around it, as a paragraph's text does.
  virtual GtkAccessibleRole accessibleRole() const;
  virtual std::string accessibilityText() const;

 protected:
  // Each runs when a mount changes that part, with the mount's old value.
  virtual void updateProps(const Props::Shared& props, const Props::Shared& oldProps) {}
  virtual void updateState(const State::Shared& state, const State::Shared& oldState) {}
  virtual void updateLayoutMetrics(
      const LayoutMetrics& layoutMetrics, const LayoutMetrics& oldLayoutMetrics) {}
  // After them, with the parts that changed.
  virtual void finalizeUpdates(UpdateMask updateMask) {}

  // Draws the component's content, as iOS's drawRect: above the view's
  // background, below its children and border.
  virtual void snapshotContent(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox) {}

  Props::Shared props_;
  EventEmitter::Shared eventEmitter_;
  LayoutMetrics layoutMetrics_;
};

class ComponentRegistry {
 public:
  // Adds a component: its descriptor, and the view each instance gets, as
  // iOS's RCTComponentViewFactory registers component view classes. Its views'
  // widgets are of `viewType`: RngtkView, or a type derived from it, for an
  // interface GTK asks of a widget's type, as GtkAccessibleText.
  template <typename Descriptor>
  void add(
      std::function<std::shared_ptr<ComponentView>(RngtkView* view)> createView,
      GType viewType = RNGTK_TYPE_VIEW);
  // What the host shares with component views, as React Native's C++ shares
  // it with component descriptors.
  const std::shared_ptr<const ContextContainer>& contextContainer() const;
};
```

The mounting manager drives the update methods, as iOS's does; the rest of the registry, which
creates the views and gives React Native's scheduler the descriptors, is the host's.

Every component instance keeps an `RngtkView`, drawn with GSK like any view, so layout,
backgrounds, borders, transforms, hit testing and pointer events work for all components.
A component view adds its content to it: a native GTK widget through `setViewNativeChild`
(Switch, TextInput, Adwaita's widgets), or its own drawing in `snapshotContent` (Image,
Text, TextInput's placeholder), which the view draws in CSS's order with its background,
shadows and border. A view in one of the theme's styles has its CSS class, as a `Card`'s has
libadwaita's `.card`, which GTK draws below everything the view draws, from the stylesheet, in
the view's states: under the pointer, pressed and focused. It can draw its native child itself there
(`setViewNativeChildDrawnByComponent`), as Text clips its selection's. A component that shows its content over everything, as Modal does, shows
a layer over the view's surface (`showSurfaceLayer`), which then alone takes input and the
keyboard focus. One whose GTK widget holds React content outside the surface's widgets, as
libadwaita's dialog holds its content in the window, beside the surface, has the view it holds
there take the surface's input (`setViewTakesSurfaceInput`), as iOS's modals take their own:
presses, touches and the pointer on it reach the views in it as they reach the surface's, and
those views are of the surface wherever GTK puts them. A popover is a surface of GTK's own: a
`Popover` and a `MenuButton` hold their `popover` slot in one, whose views take the input on it
so, and which the window's hit testing leaves to it. `ComponentView`, `ComponentRegistry`
and what component views do with the view widget (`<rngtk/View.h>`: the native child, its
layout, surface layers, views that take the surface's input outside it, the view's tag and
its component view) and the components GTK sizes (`<rngtk/SizedByGtk.h>`) are public
API; the rest of the view widget stays the host's.

The host describes every view to assistive technologies from its accessibility props, as
[accessibility](/contributing/architecture/accessibility/) describes; a component view gives it the
component's role, text and the GTK widget that describes it.

The platform's own components (Text, TextInput, Image, Switch, ActivityIndicator,
ScrollView) are a package too (`CorePackage.cpp`), which every app links first, as Android's
apps list `MainReactPackage`, so the API is exercised by code we test, and the mounting
manager keeps no per-component code. Their views take what they need, such as the window's
state, from the context container. ScrollView, whose content goes in a GtkViewport, uses `mountChild`.

### Layout

React Native lays everything out with Yoga, on its JavaScript thread, where GTK cannot be
used; GTK knows the size of the widgets it draws. Where the two meet, GTK decides, as it does
for its own widgets, by two rules (`<rngtk/SizedByGtk.h>`):

- **A GTK widget a view holds is as GTK measures it.** A component that shows a GTK widget,
  as a Switch does, has a `SizedByGtkLeafShadowNode`, and its component view keeps a
  `SizedByGtk`, which gives the shadow node's state what GTK says: the widget's natural width,
  and its height for the width the view has, as GTK measures it where it is, with the style
  it has there, as libadwaita gives a switch in a header bar margins. Yoga measures the leaf as
  that, unless its style sizes it; a widget that trades height for width, as a label that wraps
  does, gets its height again once Yoga gives it another width. Until GTK has measured it
  there, it measures as such a widget does out of any window (`naturalSizeOutOfWindow`), which
  the component sets as it registers (`setDefaultSize`). A GTK widget that holds React children GTK places, as a boxed
  list holds its rows, has a `SizedByGtkShadowNode` instead, which takes GTK's height for the
  width its style or its parent gives it, while Yoga still lays its children out, for what
  their layout gives them, as a TextInput's text. A GTK widget a view holds that also holds
  slots elsewhere, as a menu button holds its popover's content, has a
  `SizedByGtkLeafWithSlotsShadowNode`: it is as GTK measures its native child, as a leaf is,
  unless its style sizes it, and Yoga lays its slots out, which it does not a leaf's children.
- **A view a GTK widget holds is where GTK places it, as its container fills it.** React
  content a GTK widget
  holds goes in a slot (`Slot` from `@react-native-gtk/gtk/slot`), which the container puts
  where its name says (`slotName` from `<rngtk/Slot.h>`), as a header bar puts its `start`,
  `end` and `title`. The container holds each view so with its widget's own calls, through
  `<rngtk/HeldViews.h>`, which aligns it as GTK's containers align their children, while it
  holds it: the host fills it again once it lets it go. `HeldView` holds one in one place, given
  the call that sets it, as a status page's child; `HeldViews` holds many, as a header bar's
  start, given the calls that add and remove one, and whether adding puts it after the others
  or before them: it keeps them in React's order, and the keyboard focus in one that moves.
  Where a container holds many in one place, each is a slot of its own (`Slots`), so the theme
  spaces them. Along an
  axis the container fills it on (`GTK_ALIGN_FILL`, or `GTK_ALIGN_BASELINE_FILL`), it asks for no size and takes what GTK
  allocates it, which React Native lays it out at; along the others, it asks for the size of
  what it holds, which React Native lays out for the size it has across. A header bar centers
  its slots, as large as what they hold; a view switcher sidebar fills its prefix and suffix
  across, and leaves their height to what they hold; a toolbar view fills its content. Such a
  view is out of its parent's layout, as React Native lays a Modal out at the window's size,
  where GTK placed it in its React parent: its shadow node is a `SizedByGtkShadowNode`, which
  gives it GTK's position as an absolutely positioned view's `left` and `top`, from inside its
  parent's border. So its `onLayout`, `measure` and `measureInWindow`, and those of what it
  holds, say where it shows. Its parent is where its component shows it: its view, or the
  widget a container holds in the view's place (`containerChildOf`). A component whose view a GTK
  widget holds, as a navigation page, is sized so too, and so is one whose own GTK
  widget sizes it there, as a header bar in a toolbar view, which libadwaita makes 46 pixels
  high there, 40 with another top bar, and taller for what it shows.

Every other view, a view that a view holds, is laid out by Yoga at its frame, and its native
child, such as a code editor, fills it inside its padding and border. A scroll
view's content is laid out so, and GTK scrolls it. A component that sizes itself from what it
shows rather than from its widget has a shadow node
(codegen's `interfaceOnly`) whose `measureContent` reads a size from its state, as React
Native's own do.

GTK and React Native agree on sizes and positions as the surface settles
(`SurfaceSettling.cpp`), in the frame GTK gives one, before it paints. While GTK allocates, a view GTK sizes, or a surface's root, only
keeps its new size, and leaves its children unplaced. GTK moves a widget without allocating it
again when its size stays, so once GTK has allocated the surface (`GdkSurface::layout`), the
host also reads where each view GTK places is. The views with a new size or position report it
at once, on the main thread, as iOS's scroll view reports its content offset: the host commits
all of a surface's reports in one commit, as `UIManager::updateState` commits one, which mounts,
then each places its children at the frames that gave them. That gives the
views GTK sizes inside those their sizes, which settle in turn, however deep they nest. A
commit can change what a view's GTK widget holds without GTK allocating the view, as new rows
change a list's height: so each pass also measures again the GTK widget each view Yoga lays
out holds, and a new size commits in the same layout, rather than in the next. Nothing
commits or mounts while GTK allocates, which a development build checks: GTK's allocation clears
what is queued while it runs. A commit may change anything in the window, as one from JavaScript
may have landed with it, so this is what lets it.

Containers whose GTK widgets size their children themselves (AdwToolbarView,
AdwNavigationView, AdwViewStack, GtkPaned) put each child view in a slot with `mountChild`,
telling their children apart by their component views (`componentViewOf`), as iOS's component
views do by their classes, or by their slots' names, as a toolbar view finds its `content`
between its bars. A container whose children's changes apply as one, as a navigation view's are pushes
and pops, also derives from `MountingTransactionObserving`, as on iOS: it learns of each
transaction before its mutations, when it can still save what the transaction deletes, and
after them, when it applies the change. iOS libraries that wrap native navigation, such as
react-native-screens, use the same state round trip. A container keeps its children views of
their own (`ChildrenFormStackingContext`), which React Native would otherwise flatten into it
when they only lay out theirs.

A GTK container whose children must be widgets of its own kind, as a list box's must be rows,
holds the component's widget rather than its view: the component gives it to its `SizedByGtk`
(`setContainerChild`), which containers find with `containerChildOf`, shows itself in it alone,
and its view stays out of GTK's tree. A `ListBox`, a `GtkListBox`, holds its rows so, a
`ListBoxRow`'s, an entry row's or an action row's. A container that adds them only at the end,
as a preferences group adds its rows, holds them with `HeldViews`, which takes the widget a
container holds in a view's place for that view. Rows report their own activation, from
whichever list holds them, as libadwaita's do. A component that shows anywhere else too, as a
preferences group does outside a preferences page, shows its widget in its view until such a
container mounts it, which then has the component hand it over: a view's React parent never
changes, so it stays so. Such a component is sized as a view a GTK widget holds is: its
`SizedByGtk` reads where GTK places that widget, and its size, as the surface settles, and its
shadow node lays it out there. Its state is a
`SizedByGtkConcreteState` its descriptor makes (`SizedByGtkComponentDescriptor`), with data that
is a `SizedByGtkState`, or holds one as `sizedByGtk`, as an entry's does, and its shadow node is
its own as it would be otherwise, wrapped in a `SizedByGtkNode`, as an entry's is TextInput's. The container's own height
is what GTK measures it as.

### Entries

`<rngtk/Entry.h>` shows a TextInput in a widget a package gives, a `GtkEditable` that edits
through a `GtkText`, as GTK's entries and libadwaita's entry rows do. `addEntry` registers the
component with an `EntryType`, which makes the widget and says how it differs: where it shows
the placeholder, whether it hides its text itself, whether its `GtkText` is the text box
assistive technologies read, and whether a container holds it. TextInput's own component view
shows it, so it has TextInput's props, events, commands and controlled text, and JavaScript
shows a TextInput in it with `entryComponent` from `@react-native-gtk/gtk/entry`. GTK sizes
it, as a Switch: one a view holds measures as GTK measures the entry there, and one a container
holds is where GTK places it. Its state (`EntryState`) is TextInput's, with what GTK says:

```cpp
constexpr char EntryRowComponentName[] = "AdwEntryRow";

addEntry<EntryRowComponentName>(
    registry,
    {.create = adw_entry_row_new,
     .setPlaceholder = setEntryRowTitle,
     .isTextBoxItsText = true,
     .heldByContainer = true});
```

```tsx
<TextInput {...props} placeholder={title} {...entryComponent('AdwEntryRow')} />
```

### Threads

GTK is used on the main thread only. Component views run there. Native module methods run on
the JavaScript thread, and libraries such as GStreamer call back on threads of their own; both
use `runOnMainThread` before touching GTK, and event emitters, which may be called from any
thread, to reach JavaScript. Work that blocks, such as network or file access, goes elsewhere,
as the image loader's does.

JavaScript saves what it must as the app's window closes, or the session ends, once
`AppState` says the app is in the `background`, and the app runs on until it has. Native work
such a handler starts on a thread of its own, such as writing a file, is a `BackgroundTask`, as
on iOS: the module begins one with its `jsInvoker` as the work starts, and keeps it until the
work has settled its promise, as the file system package's writes do:

```cpp
AsyncPromise<> promise(rt, jsInvoker_);
// Runs on a thread of its own, as g_task_run_in_thread runs it, and keeps the
// task until it has gone.
auto work = [task = BackgroundTask(jsInvoker_), promise]() mutable {
  // Writes the file, then settles the promise.
};
```

The app ends once JavaScript has run what the work queued for it, such as the promise's
handlers, and the tasks those begin have ended in turn, or after 30 seconds, as on iOS. A
request handed to a library that finishes its work at `shutdown`, as a database that closes
there, needs no task.

### Public API

What packages build on, under `rngtk/` and versioned with the platform:

- `Package`, `ComponentView`, `ComponentRegistry`, `ReactContext` and `ApplicationConfig`;
- what component views do with the view widget (`View.h`): its tag, the native child with its
  layout, layers over its surface, views that take the surface's input outside its widgets,
  and its component view;
- the shadow node, state and component view part of a component GTK sizes (`SizedByGtk.h`),
  and slots, the React content a component's GTK widget holds (`Slot.h`);
- TextInputs in a package's entries (`Entry.h`);
- running on the main thread, for callbacks from other threads (`MainThread.h`);
- the work the app finishes once its window has closed, before it ends (`BackgroundTask.h`);
- what `Alert` asks to show, for a package's `showAlert` (`Alert.h`);
- what the host draws with from the stylesheet, PlatformColor's colors, the placeholders'
  opacity, a button's own color and an icon beside a button's label, for a package's `theme`,
  and the variant that applies now (`Theme.h`, `ThemeColors.h`);
- the app's own data and cache directories (`AppDirectories.h`);
- the window a package's dialogs and launchers belong to, their parent (`ActiveWindow.h`);
- React Native's own C++ API: shadow nodes, props, event emitters, state, TurboModules, and
  its image manager, which loads an image source as an `Image`'s, with the host's loader and
  cache, into a `GdkTexture`, as an `Avatar` loads its picture.

Anything else in the host is private, and becomes public as packages need it, such as
`setWidgetStyle` to color stock widgets, and `refreshThemeColors` for what else
changes the stylesheet, as libadwaita's accent color does. A package built for one version of the platform
rebuilds for the next; the API changes with React Native's own C++ API, which is not stable
either.

### Application hooks

```cpp
struct ApplicationConfig {
  // The GtkApplication subclass the host instantiates, such as
  // ADW_TYPE_APPLICATION. One package at most may set it.
  GType applicationType = GTK_TYPE_APPLICATION;
  // Sets the app's color scheme, as Appearance.setColorScheme asks, such as
  // through AdwStyleManager, which sets GTK's setting itself. One package at
  // most may set it; without it, the host sets GTK's setting.
  std::function<void(GtkInterfaceColorScheme)> setColorScheme;
  // Creates the window, with the surface and what shows over it as its
  // content, such as an AdwApplicationWindow. One package at most may set
  // it; without it, the host creates a GtkApplicationWindow.
  std::function<GtkWindow*(GtkApplication*, GtkWidget* content)> createWindow;
  // Shows Alert.alert's dialogs over the app's window, from what
  // rngtk/Alert.h describes, such as with AdwAlertDialog. One package at most
  // may set it; without it, the host shows GTK's alert dialog.
  ShowAlert showAlert;
  // The values of the stylesheet a package replaces GTK's with, such as
  // libadwaita's, which the host draws with: PlatformColor's colors and the
  // placeholders' opacity, in each variant, light or dark, with high contrast
  // or not. One package at most may set it; without it, GTK's own theme's.
  std::shared_ptr<const Theme> theme;
};
```

A `Theme`'s values come from tables generated from the stylesheet the library ships, never
from widgets, as the [contributing guide](/contributing/#updating-the-generated-styles)
describes: the Adwaita package's has libadwaita's, with the accent the user picked from its
style manager, and the standalone colors made from it with `adw_rgba_to_standalone`. It also
fills a button with its own color as libadwaita's suggested button, through `--accent-bg-color`,
and lays out an icon beside a button's label with `AdwButtonContent`. The host
reads the variant from GTK's settings, which libadwaita's style manager sets in an Adwaita app.

Hooks are added as packages need them. `Package::applicationCreated` hands a package the
`GtkApplication*` before it runs, so it connects to GTK's own signals: at `startup`, it calls
`gst_init`, say, and at `shutdown` it saves what it holds. The host's handlers come first, so
React Native has stopped by a package's `shutdown`, and GTK still runs. The app ends once its
window has closed and JavaScript has saved what it must, as GTK's apps end with their windows.
The host hides the window as it closes, so an app a package keeps running, by holding the
application at `startup`, shows the same window at the next launch.

Two packages setting the same exclusive hook is a startup error that names both. React
Native's root view fills the window's content. An Adwaita app's
header bar and toolbars are components rendered by React Native (`<ToolbarView>`,
`<HeaderBar>`), as in GTK, where they are part of the window's content.

## Linking

Apps have no native project of their own, as they have `android/` and `ios/`: the platform
builds each, with its CMake project for apps, which generates what differs between apps from
the app's `app.json` and its dependencies, as Expo's apps generate their native projects:

```
host/app/
  CMakeLists.txt    runs generate-gtk, and builds and installs the app's executable
  main.cpp          runs the host with linkedApp(), the app and its linked packages
  LinkedApp.h       declares linkedApp(), which generate-gtk writes
```

The platform's `react-native.config.js` (`cli/`):

- `projectConfig` reads the app from its `app.json` and `package.json`: its name, display
  name, application ID, window sizes, the MIME types and URL schemes it opens, and what the
  desktop shows of it.
- `dependencyConfig` returns a dependency's `gtk/` directory, CMake target, and the header
  and factory function of its package, and what it needs of the app's Flatpak, from the
  dependency's `react-native.config.js`, and its `codegenConfig`.

`react-native generate-gtk`, which the project runs when it is configured, writes into the
build directory, a module each:

- autolinking (`autolink.js`): each package's codegen output, from its `codegenConfig`,
  generated as on Android, with only the C++ built (`rngtk_add_codegen_library`), what builds
  each package (`add_subdirectory`), with `RNGTK_LINKED_LIBRARIES` for the app's executable,
  and `LinkedApp.cpp`: `rngtk::App linkedApp()`, the app as `app.json` describes it, with its
  packages;
- what the desktop knows the app by (`desktopFiles.js`): its launcher and its D-Bus service,
  escaped for their formats, naming the executable where the build installs it;
- `app.cmake` (`generate.js`), which the project includes: the host, unless the build has it,
  the packages, and the app's name, entry, application ID, icon and metainfo.

React Native GTK's own apps are built so too, which its repository's build includes: the
playground links the Adwaita package, the tests app the tests' package, the tests' Adwaita app
the Adwaita package, and the benchmarks' apps the benchmarks' package, the native code of an
app's own. A package finds the system libraries it uses in its own `gtk/CMakeLists.txt`,
with `pkg_check_modules`, as the host finds GTK.
