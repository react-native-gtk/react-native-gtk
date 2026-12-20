---
title: Screenshot tests
description: Check what the host renders, and how it responds to input.
---

`apps/tests` holds the host's screenshot tests, in an app built as any app is, which links the
widgets package and the tests' native package. Each screen is an app the executable runs by name
(`--app=<Screen>`); each
scenario, in `apps/tests/scenarios`, an area in each file, runs a screen, sends it input, and
compares its
screenshots with their references. The harness that runs them is in `apps/tests/harness`, on
the automation tool in `packages/automation`, which runs an app on a headless desktop of its own, drives
it with real input, and saves what it shows. A
scenario can also compare the accessibility tree, as assistive technologies read it, with its
reference, a text file.

```sh
pnpm test:host                          # every scenario
pnpm test:host text-input hover         # some of them
pnpm test:host ListBox                  # a screen's
pnpm test:host --update                 # new references for those that differ, after an intended change
pnpm test:host --jobs=1                 # one scenario at a time
```

The host runs on the automation tool's headless compositor, with GNOME's fonts and emoji alone, GNOME's default settings, and GTK's
Vulkan renderer on Mesa's software driver, so screenshots depend on neither your desktop nor your
GPU. Each app gets a compositor of its own, with a home and a session bus of its own. Scenarios run side by side,
one for each processor (`--jobs`), each worker with an automation tool of its own. The
compositor's seat has a mouse, a keyboard and a touchscreen, as a person's desktop does, so the
window has the keyboard focus, and the pointer starts in the screen's top left corner. The
development scenarios then run one at a time, with nothing else running. The window fills the
screen, 800 by 600; in a windowed scenario (`windowed`), it takes its own size, and its steps can
resize it (`resize(width, height)`), as dragging its edge does, down to its minimum size. The
tests app's windows have no title bar (`app.json`'s `gtk.window.titleBar`), so a screen's
coordinates are the same in both, except in windows the `TitleBar` screen opens with one. At
`scale: 2`, as on a HiDPI screen, the app draws at twice the size, and its screenshots have two pixels for each of the coordinates its steps use: the
website's pictures are taken so. A scenario can set the desktop's text scaling
(`textScale`), interface font (`fontName`, a Pango font name such as `'Adwaita Mono 11'`), color scheme (`colorScheme`), accent color (`accentColor`, one of GNOME's, such as `'purple'`), animations (`animations`), reduced motion
(`reducedMotion`) and overlay scrollbars (`overlayScrolling: false` for scrollbars beside the
content), which GTK and libadwaita read from the desktop's Settings portal, as on GNOME, over
GNOME's defaults, with animations off unless set, as they draw differently each run, and the
caret not blinking. A step can change them while the app runs
(`changeSettings({colorScheme: 'dark'})`), as a person does in GNOME's Settings, to check how the
app follows them. A scenario can also set the person's languages (`languages`), lay the screen out right to left (`rightToLeft`), leave out GTK's shadow around its
windows (`windowShadows: false`, which the website's windows are taken with), and launch the app
with files and URLs (`opened`), which a step can open with the running app too (`open`). A development scenario (`dev`) runs from Metro, which
the runner starts on port 48081, to check what React Native shows while developing, such as
LogBox; with `metroReload`, the runner sends Metro's reload, as Metro's terminal does, once the
app runs or once the host logs a given text, and expects the app to start again. Screens
request what the runner serves on port 47613: the files in `assets/`, and the Network screen's
endpoints under `/network/`, with a WebSocket that echoes. A scenario with accessibility trees
runs its app on an accessibility bus of its own, with AT-SPI's registry on it; the others run
with GTK's accessibility turned off. A scenario fails when the host logs an error, or GLib a
critical or a warning, as GTK and libadwaita do, unless the scenario causes it
(`expectedErrors`), and when the app doesn't exit, with status 0, once its windows are closed,
as a person closes them, or once the session ends, as at logout, which the automation tool's portal
says (`logout`), or doesn't log what it must by then (`expectedLog`). GTK runs with `GTK_DEBUG=geometry`, which warns about sizes asked for
while it allocates. On Fedora, the tests need:

```sh
sudo dnf install adwaita-sans-fonts adwaita-mono-fonts google-noto-color-emoji-fonts mesa-vulkan-drivers dbus-daemon at-spi2-core
```

and Rust, with rustup, which builds the automation tool with the host.

What a screen draws differently each run whatever the desktop's settings, as libadwaita's
spinner turns, a scenario leaves out of its comparison (`moving`), as rectangles; the screen
shows what lays it out around them, such as an outline.

A failed scenario leaves its screenshots, a diff image of each with the differing pixels in red,
its accessibility trees, and the host's log in `apps/tests/build/results/<scenario>/`, and
Metro's log, from the development scenarios, is `apps/tests/build/results/metro.log`. With
`--update`, a scenario whose screenshot or tree is new, or differs from its reference, makes it
the reference instead, and the others' references stay as they are. Scenarios that check the
same reference must agree on it: one that differs from what another saved in the same run
fails. Look at every new or changed reference
before committing it: a reference that shows a bug makes the bug the expected result.

## Benchmarks

`apps/benchmarks` is an app that measures a release build: startup, memory, mounting many views,
idle CPU, scrolling a long list, with and without images, and mounting and resizing a settings
page of action rows with switches, built with libadwaita's widgets and again in plain views: what it takes for GTK's layout and React
Native's to agree, as the surface settles, is the difference. The automation tool resizes the window
a step each refresh, in a window of its own size, as a person dragging its edge does. It needs a
release build:

```sh
cmake -S . -B build/release -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_BUILD_TYPE=Release
cmake --build build/release
node apps/benchmarks/run.mts --renderer=cairo
node apps/benchmarks/run.mts --only=settings   # the settings page's
node apps/benchmarks/run.mts --mutter          # on Mutter, with the GPU
```

It runs the app on the automation tool's compositor, with Mesa's software renderer, so its frame
times are not a GPU's or a real display's: use it to compare builds. With `--mutter`, it runs it on
GNOME's compositor, the machine's Mutter, headless, where it draws on the GPU, with GTK's own choice
of renderer, as on a person's desktop, without a window on yours. Nothing resizes a window on Mutter
yet, so it skips the resizing scenarios.

It measures frames from outside the app, with the automation tool's profiler, from GTK's marks of
each frame its frame clock runs and of when the compositor presented it, which cost the app a little
time. `firstFrameMs` is the time from the app's start until its first frame was presented. While the
list scrolls or the window resizes, there is always something new to show, as the list scrolls more
often than any display refreshes, so a refresh that shows nothing was missed: `framesPerSecond`, the
app's own time for each frame (`frameMsP50` to `frameMsMax`), the gaps between presented frames
(`presentGapP50` to `presentGapMax`), `stutters`, the gaps longer than a refresh, and
`refreshesMissed`. The refresh interval is the median gap, as GTK marks none. Over several runs, each
is the median, but for the gaps' worst values, `stutters` and `refreshesMissed`, which are the worst
run's.

## The CLI

`pnpm test:cli` tests what the CLI makes of an app's files, in Node: its configuration and its Flatpak
manifest, from a lockfile, and what `create-react-native-gtk` asks, in a real terminal, through
Python's `pty` module. `pnpm test:new-app` tests the whole path a new app takes, in Flatpak, from
the packages as they'd be published: it creates an app, runs its Jest tests, builds its Flatpak to
share, and runs it.

## The mocks

Apps' [Jest tests](/guides/testing-apps/) run on `@react-native-gtk/jest-preset`, which loads each
package's mocks of its native modules and components, in `<package>/jest/`. A component's mock
renders what a person perceives, as the accessibility tree in its screenshot tests says: its text,
role, name and states, and what a press does. Each native component and module gets its mock in the
same change, and a new package's mocks are in the preset's list (`packages/jest-preset/setup.js`).
`pnpm test:jest` runs each mock's tests, in `<package>/jest/test/`, the router's testing library's,
and the app template's, on the workspace's packages.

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
long press opening a context menu, a window resized laying the app out again.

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
`click`, `rightClick`, `drag`, `wheel`, `keys`, `chord`, `text`, `tap`, `longPress` and, in a
windowed scenario, `resize`, from `apps/tests/harness/input.mts`, make the automation tool's actions, at
points in the window, from its top left corner, as its screenshots show it; keys are named as
their keysyms are (`Return`, `space`, `BackSpace`). Before each gesture, a click, a drag, a
wheel's turn, a tap or keys, the app settles, as a person looks before acting, so a click lands
on what the last one showed. `move`, `keyDown` and `keyUp`, and `wait(ms)`, for what takes time,
such as a long press, go as they come, for what acts while the app moves on purpose, such as the
wheel stopping an animated scroll. `'until <text>'` waits for the app to log the text, as a
screen does once its list has rendered, and `FOCUS_MOVED` for the keyboard focus to move to
another window, as an alert's opens or closes. `'metro <method>'` sends Metro's message to the
app, as its terminal does: `'metro devMenu'` as <kbd>d</kbd> does.
`'screenshot <name>'` and `'tree <name>'` are checkpoints: each saves the screenshot or the
accessibility tree, once the app has settled after the input before it, which it must, unless
the scenario has `moving` areas, and compares it with
`references/<name>.png` or `.txt`, so one run checks each moment of a path. Without a name, a
checkpoint takes the scenario's, and a case that checks nothing ends with `'screenshot'`. A name
the scenario used already must match what it saved then, as a round trip ends where it started.
`'cursor <name>'` checks, once the app has settled, that it shows that cursor under the pointer,
as CSS names it (`pointer`, `text`, `default`), which screenshots leave out.
`'clipboard <text>'` checks, once the app has settled, that the app copied that text, as another
app pastes it from the desktop's clipboard, so a scenario checks a copy without pasting it back.
`'window <id>'` sends the input and takes the screenshots that follow in the window the automation tool
names so (`w2`), in its coordinates, and `'window main'` in the main window again; a new window
goes where it covers no other, as Mutter places it, or else in the middle of the screen.
`activate('new-window')` activates the app's action, as GNOME Shell's "New Window" does.
`text('Hello GTK')` types, with Shift for capitals.

The harness drives the automation tool through its protocol, with the automation tool's client
(`@react-native-gtk/automation`, typed by `packages/automation/protocol.ts`): the actions in a row go as one request, and reach the app
over Wayland, as a person's. The automation tool takes the screenshots, as a desktop takes a window's: it
composites the buffers the app gave its compositor, the window's and those of what shows over
it, its dialogs, menus and tooltips, but not the app's other windows, onto a transparent image of the window, its title bar
included and its shadow left out, without the pointer's cursor. It reads the accessibility
trees over AT-SPI, as a screen reader does. Settling is exact: the host says, on a Wayland
protocol of its own (`rngtk_driven_v1`, below), when it has handled the input and what it
caused shows, and the compositor then waits until nothing of the app moves.

## Driving an app

`drive-gtk`, the automation tool's command, runs an app on a desktop of the tests' kind, with the same
real input, a command at a time, as an agent checking a change does: it looks at the app, acts
on it, and looks again. An app runs it as `npx react-native drive-gtk`, in Flatpak
([Driving your app](/guides/driving/)); the repository runs it on its own build. `start` runs the app, a development build, in a session that holds it
until `stop`, and returns once the app has drawn its first views; each other command returns once
the app has settled after it. An app from Metro keeps it, so Fast Refresh applies each edit while
the session runs.

```sh
pnpm start                                                            # Metro, in another terminal
pnpm drive start -- ./build/host/tests/bin/host-tests --app=Entries   # or --bundle=<file>
pnpm drive screenshot                                                 # prints the PNG's file
pnpm drive tree                                                       # the accessibility tree
pnpm drive click 82 202
pnpm drive type 'Hello GTK'
pnpm drive key Control+a Delete
pnpm drive resize 360 600                                             # as dragging its edge does
pnpm drive logs                                                       # what the app logged since the last logs
pnpm drive record demo.mp4                                            # until stop-recording
pnpm drive marks                                                      # GTK's marks, with start --profile
pnpm drive stop-recording                                             # prints the video's file
pnpm drive stop
```

The app runs in a window on a 1920 by 1080 screen, so `resize` resizes it, its title bar
included, down to its minimum size. `click`, `double-click`, `hover`, `right-click`, `drag`,
`scroll`, `tap` and `long-press` take a point, or two for a drag, in the window's pixels, as its
screenshots show it, from its top left corner, above any title bar, wherever it is on the
screen; a dialog shows over the window, in the same coordinates. The window is the app's main
one, or the one `--window <id>` names, as `windows` lists them, which `screenshot` then shows,
with its dialogs. `scroll` then takes `up`,
`down`, `left` or `right`; `key` takes keysyms' names, with modifiers (`Control+a`); `tree --json`
prints the tree as data, each object with a ref; `windows` lists the app's windows;
`desktop` shows what the app shows on the desktop, its notifications and the file dialog it
opened; `press-notification <id> [button]` presses a notification, or its button with that label,
as a person does on the desktop; `open <uri…>` opens files and URLs with the running app, as
another app does; `activate <action>` activates one of the app's actions, as GNOME Shell's
"New Window" activates `new-window`; `choose-files <path…>` chooses files in the file dialog, absolute
or in the app's home (`~/notes.txt`), or `cancel-file-chooser` cancels it;
`low-memory-warning [low|medium|critical]` warns the app that memory is low; `copy <text>`
copies text to the clipboard, as another app does, and `clipboard` prints the text the app
copied, as another app pastes it;
`start --color-scheme=dark` runs the desktop dark, and `start --scale=2` runs it at a
high-density screen's scale, which gives screenshots and recordings two pixels for each of the
window's. `pnpm drive help` lists them. Each command prints the errors the app logged since the
last.

`record [file]` records a video of the window for people, such as for a video that presents the
app, until `stop-recording`, which prints its file, or `stop`. The compositor takes a frame,
composited as a screenshot is, at each of the output's refreshes after something it shows
changed, and a thread of its own compresses it, with LZ4, into a file beside the video; once the
recording ends, another encodes the frames with GStreamer, at 60 frames a second, as AV1 in an MP4
file or VP9 in a WebM file (`src/recording/`). So the app has the machine while it is recorded,
and the video has every frame it presented, at the time it presented it. From each command's input
until the app has settled after it, the video keeps the time as it went; between commands, it holds
the app for 0.6 seconds and leaves the rest out, unless `record --real-time` keeps it. A video
shows only what the app does: no pointer, no finger. It keeps the window's size when recording
started, with its corner where it is, and is black where the app shows nothing, such as the
window's rounded corners. The session writes it in its recordings' directory,
`$XDG_CACHE_HOME/rngtk-automation/sessions/<session>/`, which the app's sandbox shares, and
`stop-recording` moves it to the file `record` was given.

`start --profile` has the automation tool collect the marks GTK and GLib make in the app, as
Sysprof does (`src/profiler/`): it hands the app one end of a socket pair as `SYSPROF_CONTROL_FD`,
and each thread of the app that marks something, in each library that links sysprof's collector,
asks on it for a ring buffer, a memfd the thread writes its marks to. A thread of the automation
tool's own answers and drains the rings every 10 milliseconds, as a full ring holds its writer up,
and frees a thread's ring once the thread has ended. It keeps the last 100,000 marks; once the app
has exited, it drains the rings a last time, and the marks stay readable until the next launch.
`marks` prints GTK's since the last `marks`, the latest 300 unless `--limit` says otherwise, from
the app's start (`launch`'s `spawnedUs`), and `marks --all` GLib's too, which mark each source the
main loop dispatches: the app's alone, not those of the processes it starts, which inherit the
socket. The protocol's `marks` reads them from a point on, in the order they were collected, which
isn't the order of their times: a span, such as a frame, is marked once it ends.

`start` starts a session: the automation tool serving its protocol on a socket (`rngtk-automation serve
--socket`), which the other commands, in `packages/automation/cli`, connect to. A session nobody
drives for an hour stops, and its app with it (`--idle-timeout=<minutes>`). Each session has a
desktop of its own, and the commands drive the session of the project they run in, named after
its directory, so agents driving apps in different projects or worktrees each drive their own.
`--session=<name>` runs another beside it, such as a second app of the repository's, and
`sessions` lists those running. Unlike the tests' apps, which start
with nothing stored, the driven app keeps what it stores in your data, cache and state
directories (`XDG_DATA_HOME` and the rest), where it does when it runs on its own; its home and
its settings are the desktop's. A command fails with the app's log once the app has exited. The
session keeps its screenshots and its log, `session.log`, in
`$XDG_RUNTIME_DIR/rngtk-automation/sessions/<session>/`, until the next `start`. For an app,
`react-native drive-gtk` runs the session in its development build's sandbox, with the automation tool
built in GNOME's SDK (`@react-native-gtk/automation-linux-x64`, which
`packages/automation/scripts/build-prebuilt.mts` fills). `pnpm test:automation` tests the automation tool, and
`drive-gtk` on the tests app.

## Development aids

The host answers the automation tool, on a Wayland protocol of its own.
Input, resizing the window, screenshots and the cursor come through the compositor, as a person's
hands and eyes do, and the accessibility tree through the accessibility bus, as a screen reader
reads it; the host says only when what the app committed shows, which only it knows. The
automation tool also answers the desktop's portal on the app's session bus, with its Notification portal:
it keeps the app's notifications as the desktop's list, and pressing
one activates its action as GNOME Shell does, through the app's `org.freedesktop.Application`.
It knows the app by the name it owns on the bus, as a `GApplication` owns its ID, which it
also starts the app with as the desktop does, calling `Activate`, or `Open` with the files and URLs
the app launches with, and calls `Open` on to open more as it runs. Its
FileChooser portal keeps the file dialog the app opens, which it answers with `chooseFiles` or
`cancelFileChooser`. A scenario's `desktop` step reads both into a reference. The
bus lists the portal as a service it could start, as GTK uses a portal outside a sandbox only
then, so GTK's file dialogs come to it, as they do in Flatpak. Its Settings portal answers
GNOME's settings as a new session has them, the defaults of the installed schemas GNOME's own
portal answers with, under the scenario's settings, and `org.freedesktop.appearance` as GNOME's
portal makes it from them; `changeSettings` changes them, and the portal says which changed, as
GNOME's does. On the app's own system bus, the automation tool is low-memory-monitor: a
`lowMemoryWarning` step warns the app that memory is low, and the portal passes the warning on, as
the MemoryMonitor portal does for an app in a sandbox. Its compositor copies to the clipboard as
another app does, with a `copy` step, and offers it to the window with the keyboard's focus, as
Wayland does. What else GTK asks of a portal it answers as
a desktop with nothing more: its OpenURI portal no other apps to open a URI with, and its
ProxyResolver portal no proxy, so an app in Flatpak connects to Metro directly. Without the portal (`portal: false`), GTK and
libadwaita take their own defaults, so such a scenario can't set the desktop's settings. Only
development (Debug) builds have it, as Android and iOS keep their development tools to debug
builds; a release build ignores it.

`rngtk_driven_v1`, a Wayland protocol of the host's (`host/protocols/rngtk-driven-v1.xml`),
which only the automation tool's compositor offers (`packages/automation`): the host binds it on
GDK's connection before the window shows, and says on it when the app has drawn its first
views and, asked after input, when it has settled. It waits in rounds: JavaScript runs what
was queued for it, events and the renders they cause, at its scheduler's lowest priority, or
drops it, as it drops what was queued when a task throws; then
no JavaScript timer is due within 300 ms, no committed views wait to mount and no image loads,
or it waits for them and starts again; then every window draws, and once that frame has
reached the compositor, the round ends. A round in which React committed nothing is the last.
When its time is up, it says what it still waited for; network requests in flight it says,
and never waits for. The compositor then waits until nothing of the app commits for two
refreshes, as an animation commits at each.

An accessibility tree has one line for each object, indented below its parent, with its role,
name, description, states (in AT-SPI's order), placeholder, text, value, actions and labels,
then what the app announced.
