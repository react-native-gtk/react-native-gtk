---
title: Screenshot tests
description: Check what the host renders, and how it responds to input.
---

`apps/tests` holds the host's screenshot tests, in two apps, built from their `gtk/` projects
as any app is: the tests app, which links the tests' native package, and, in
`apps/tests/adwaita`, the tests' Adwaita app, which links the Adwaita package, with the Adwaita
screens and some of the tests app's. Each screen is an app the executable runs by name; each
scenario, in `apps/tests/scenarios`, an area in each file, runs a screen, sends it input, and
compares its
screenshots with their references. The harness that runs them is in `apps/tests/harness`, on
`@react-native-gtk/driver` (`packages/driver`), which runs an app on a headless desktop of its
own, drives it with real input, and saves what it shows. A
scenario can also compare the accessibility tree, as assistive technologies read it, with its
reference, a text file.

```sh
pnpm test:host                          # every scenario
pnpm test:host text-input hover         # some of them
pnpm test:host ListBox                  # a screen's
pnpm test:host --update                 # new references for those that differ, after an intended change
pnpm test:host --jobs=1                 # one scenario at a time
```

The host runs in a headless Weston, with one font, fixed GTK settings, and GTK's Vulkan
renderer on Mesa's software driver, so screenshots depend on neither your desktop nor your GPU.
Scenarios run side by side, half as many as the processors, up to 8 (`--jobs`), each worker
with a Weston of its own, as the window's focus is the compositor's. Its seat has a mouse, a
keyboard and a touchscreen, as a person's desktop does, so the window has the keyboard focus, and
the pointer starts in the screen's top left corner. The development scenarios
then run one at a time, with nothing else running. Weston's kiosk shell shows the window full
screen, 800 by 600, without its title bar; a windowed scenario (`windowed`) runs under its
desktop shell instead, where the window takes its own size, with its title bar, and can
resize it (`resize`). A scenario can set the desktop's text
scaling (`textScale`) and color scheme (`colorScheme`), which libadwaita takes from
`ADW_DEBUG_COLOR_SCHEME` rather than from GTK's settings, and run a screen of the Adwaita app
(`app: 'adwaita'`). A development scenario (`dev`) runs from Metro, which
the runner starts on port 48081, to check what React Native shows while developing, such as
LogBox; with `metroReload`, the runner sends Metro's reload, as Metro's terminal does, once the
app runs or once the host logs a given text, and expects the app to start again. Screens
request what the runner serves on port 47613: the files in `assets/`, and the Network screen's
endpoints under `/network/`, with a WebSocket that echoes. Each worker has an
accessibility bus of its own, with AT-SPI's registry on it, for the accessibility scenarios;
the others run with GTK's accessibility turned off. A host's log fails a scenario when
it reports an error, or GLib reports a critical or a warning, as GTK and libadwaita do,
unless the scenario causes it (`expectedErrors`). GTK runs with `GTK_DEBUG=geometry`, which
warns about sizes asked for while it allocates. On Fedora, the tests
need:

```sh
sudo dnf install weston libweston-devel adwaita-sans-fonts adwaita-mono-fonts mesa-vulkan-drivers dbus-daemon at-spi2-core
```

What a screen draws differently each run whatever the desktop's settings, as libadwaita's
spinner turns, a scenario leaves out of its comparison (`moving`), as rectangles; the screen
shows what lays it out around them, such as an outline.

A failed scenario leaves its screenshots, a diff image of each with the differing pixels in red,
its accessibility trees, and the host's log in `apps/tests/build/results/<scenario>/`. With
`--update`, a scenario whose screenshot or tree is new, or differs from its reference, makes it
the reference instead, and the others' references stay as they are. Scenarios that check the
same reference must agree on it: one that differs from what another saved in the same run
fails. Look at every new or changed reference
before committing it: a reference that shows a bug makes the bug the expected result.

## Benchmarks

`apps/benchmarks` is an app that measures a release build: startup, memory, mounting many views,
idle CPU, and scrolling a long list, with and without images. Its Adwaita app, in
`apps/benchmarks/adwaita`, mounts and resizes a settings page of action rows with switches, built
with libadwaita's widgets and again in plain views: what it takes for GTK's layout and React
Native's to agree, as the surface settles, is the difference. It resizes the window on each frame,
under Weston's desktop shell, as a person dragging its edge does. It needs a release build:

```sh
cmake -S . -B build/release -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_BUILD_TYPE=Release
cmake --build build/release
node apps/benchmarks/run.mts --renderer=cairo
node apps/benchmarks/run.mts --only=settings   # the Adwaita app's
```

It runs headless, so its frame times are not a GPU's or a real display's. Use it to compare builds.
With `--session`, it opens its windows on your desktop instead, which must stay visible, and says
what a person sees.

While the list scrolls, it records what the compositor reports for each frame the app paints, from
GDK's frame timings, so it adds no frames of its own. The list always has something new to show, as
it scrolls more often than any display refreshes, so a refresh that shows nothing was missed:
`framesPerSecond`, the gaps between presented frames (`presentGapP50` to `presentGapMax`), `stutters`,
the gaps longer than a refresh, and `refreshesMissed`. Over several runs, each is the median, but for
the gaps' worst values, `stutters` and `refreshesMissed`, which are the worst run's. A compositor with
a variable refresh rate may report no refresh interval, which then is the median gap.

## The CLI

`pnpm test:cli` tests what the CLI makes of an app's files, in Node: its configuration and its Flatpak
manifest, from a lockfile, and what `npm create react-native-gtk` asks, in a real terminal, through
Python's `pty` module. `pnpm test:new-app` tests the whole path a new app takes, in Flatpak, from
the packages as they'd be published: it creates an app, builds its Flatpak to share, and runs it.

## The router

`pnpm test:router` tests how the router makes routes of files and matches hrefs, in Node. The
`router-conformance` scenario tests how it navigates: its screen mounts routes from memory, case by
case, on the Adwaita navigators, logs each failure as an error, which fails the scenario, and
shows how many passed. `pnpm typecheck` runs
`apps/tests/router-types`, whose `@ts-expect-error` lines are hrefs that must not type-check. Many of
the cases are Expo Router's, whose behaviour the router follows.

## Real input

A scenario's steps send a person's mouse, keyboard and finger, so a test covers what GTK itself
does with them: the wheel scrolling a `ScrollView`, Tab moving the focus, a drag selecting text, a
long press opening a context menu. The development aids below call the host's handlers themselves,
and do not: a widget that consumes a press on its way to them passes a simulated click and fails a
person's.

```ts
...screen('ScrollView', {}, {
  '': [],
  wheel: [...wheel(200, 300, 3), 'screenshot', ...wheel(200, 300, -3), 'screenshot scroll-view'],
}),
```

`screen()` declares a screen's scenarios, `scroll-view` and `scroll-view-wheel` here: one for
each case, named after the screen and the case, with the settings they share, such as the app
(`app: 'adwaita'`) and the errors they cause, and `before`, the steps each starts with.

The steps start once the window has the keyboard focus and has drawn React's first views.
`click`, `rightClick`, `drag`, `wheel`, `keys`, `tap` and `longPress` make the input commands,
and `'wait <ms>'` waits between them, for what takes time, such as a long press. `'until <text>'`
waits for the app to log the text, as a screen does once its list has rendered, and `FOCUS_MOVED`
for the keyboard focus to move to another window, as an alert's opens or closes.
`'screenshot <name>'` and `'tree <name>'` are checkpoints: each saves the screenshot or the
accessibility tree, once the app has settled after the input before it, and compares it with
`references/<name>.png` or `.txt`, so one run checks each moment of a path. Without a name, a
checkpoint takes the scenario's, and a case without one ends with `'screenshot'`. A name the
scenario used already must match what it saved then, as a round trip ends where it started.
`text('Hello GTK')` types, with Shift for capitals.

The input commands go to the driver's Weston module, `packages/driver/weston-input`, which adds
the seat to each worker's Westons, and reach the app over Wayland. The host takes each checkpoint
on a signal from the driver (`RNGTK_SCREENSHOT_ON_SIGNAL`). The module needs `libweston-devel`.

## Driving an app

`drive-gtk`, the driver's command, runs an app on a desktop of the tests' kind, with the same
real input, a command at a time, as an agent checking a change does: it looks at the app, acts
on it, and looks again. An app runs it as `npx react-native drive-gtk`, in Flatpak
([Driving it](/guides/flatpak/#driving-it)); the repository runs it on its own build. `start` runs the app, a development build, in a session that holds it
until `stop`, and returns once the app has drawn its first views; each other command returns once
the app has settled after it. An app from Metro keeps it, so Fast Refresh applies each edit while
the session runs.

```sh
pnpm start                                                   # Metro, in another terminal
pnpm drive start -- ./build/host/playground/bin/Playground   # or --bundle=<file>
pnpm drive screenshot                                        # prints the PNG's file
pnpm drive tree                                              # the accessibility tree
pnpm drive click 82 202
pnpm drive type 'Hello GTK'
pnpm drive key Control+a Delete
pnpm drive logs                                              # what the app logged since the last logs
pnpm drive stop
```

`hover`, `right-click`, `drag`, `scroll`, `tap` and `long-press` take a point, or two for a drag,
in the window's pixels, 800 by 600, from its top left corner, and `scroll` then `up` or `down`;
`start --color-scheme=dark` runs the desktop dark. `pnpm drive help` lists them. A command fails with the app's log once the app
has exited. The session keeps its screenshots and its log, `session.log`, in
`$XDG_RUNTIME_DIR/rngtk-driver/`, until the next `start`. It needs what the tests need, and the
driver's Weston module from the repository's build. `pnpm test:driver` tests it on the tests app.

## Development aids

The host simulates input from environment variables, which help when checking a change by hand.
The scenarios use real input instead; the `development-aids` scenarios keep the aids working, as
each draws what the same real input does, and windowed scenarios resize with `RNGTK_RESIZE`
(`resize`). Only development (Debug) builds have them, as Android and iOS keep
their development tools to debug builds; a release build ignores the variables. Once the
app has drawn its first views, they resize the window, then type, then hover, then click, then
move the focus:

- `RNGTK_RESIZE=<width>,<height>[;…]` resizes the window to those sizes, its title bar
  included, as the user would, down to its minimum size. A compositor that shows windows full
  screen, such as Weston's kiosk shell, keeps their size.
- `RNGTK_TYPE=<text>` types into the focused text input; a newline presses Return.
- `RNGTK_HOVER=<x>,<y>[;…]` moves the pointer through those points.
- `RNGTK_CLICK=<x>,<y>[,<milliseconds>[,<button>]][;…]` clicks those points with the mouse,
  with GDK's button number (1, the primary, by default; 3 is the secondary). A GTK widget there
  that activates, such as a Switch's or a header bar's back button, is activated instead. While a dialog is open, such as an alert's, a
  click activates its button at that point of the dialog.
- `RNGTK_FOCUS=<next|previous|activate|escape>[;…]` moves the keyboard focus as Tab and
  Shift+Tab do, activates the focused view or widget as Return does, or presses Escape, which
  runs the Escape shortcut of the focused widget or its nearest ancestor that has one, such as
  a modal's.
- `RNGTK_SCREENSHOT=<file.png>` saves the window's content on its background, as it shows,
  without its title bar, with the popovers open over it, such as a menu, or the open dialog,
  then quits.
  `RNGTK_SCREENSHOT_DELAY=<milliseconds>` sets when.
- `RNGTK_ACCESSIBILITY_TREE=<file.txt>` saves the accessibility tree at the same time, as
  assistive technologies read it over AT-SPI: one line for each object, indented below its
  parent, with its role, name, description, states, placeholder, text, value, actions and
  labels, then what the app announced, and the cursor under the pointer, which screenshots
  leave out, unless it is the default. It reads the bus GTK connects to:
  `AT_SPI_BUS_ADDRESS`, or the desktop's.
