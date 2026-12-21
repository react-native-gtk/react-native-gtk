---
title: Driving your app
description: Let an AI agent run your app on a desktop of its own, see what it shows, and use it as a person does.
---

`npx react-native drive-gtk` runs your app's development build on a headless desktop of its own,
and drives it with a real mouse, keyboard and finger, one command at a time. An AI agent uses it to
check its work: it looks at a screenshot, reads what a screen reader reads, clicks, and types.

```sh
$ npx react-native drive-gtk start
$ npx react-native drive-gtk screenshot
…/screenshot-1.png
$ npx react-native drive-gtk click 120 80
$ npx react-native drive-gtk type 'Groceries'
$ npx react-native drive-gtk key Return
$ npx react-native drive-gtk tree
$ npx react-native drive-gtk stop
```

Points are the screenshot's pixels, from its top left corner. The app keeps running between
commands, and Fast Refresh applies each edit. Each command returns once the app has settled, and
prints the errors the app logged since the last.

## Commands

| Command | What it does |
| --- | --- |
| `start` | Builds the app as `npm run gtk` does, starts Metro unless it runs, on the port `npm run gtk` chooses or `--port` gives, and returns once the app shows |
| `screenshot`, `tree` | Saves what the window shows, or prints its accessibility tree |
| `click`, `double-click`, `right-click`, `hover`, `drag`, `scroll` | Use the mouse at a point |
| `tap`, `long-press` | Use a finger |
| `type`, `key` | Type text, or press keys such as `Tab` and `Control+a` |
| `resize` | Resizes the window, as dragging its edge does |
| `open` | Opens a URL or a file with the app, as another app does |
| `logs` | Prints what the app logged since the last `logs` |
| `record`, `stop-recording` | Record a video of the window, and save it |
| `marks` | Prints GTK's marks since the last `marks`: frames, input and startup, with `start --profile` |
| `stop` | Closes the app, and the Metro `start` started |

`npx react-native drive-gtk help` lists them all. A new app's `AGENTS.md` tells agents how to use
them.

## Recording videos

`record` records a video of the window, with what shows over it, such as for a video that presents
your app. `stop-recording` ends it, and prints its file once it's saved:

```sh
$ npx react-native drive-gtk start --scale=2
$ npx react-native drive-gtk record demo.mp4
$ npx react-native drive-gtk click 120 80
$ npx react-native drive-gtk type 'Groceries'
$ npx react-native drive-gtk stop-recording
…/demo.mp4
```

The video has every frame the app showed, at 60 frames a second, as AV1 in an `.mp4` file, or VP9
in a `.webm` file. It keeps the time each command takes, until the app has settled after it. Of the
wait between commands, while an agent decides what to do next, it keeps only a moment, so it shows
the app as if someone used it without pause; `record --real-time` keeps the waits. The video shows
only your app: no pointer, no finger. Where the app shows nothing, such as the window's rounded
corners, it's black. It keeps the window's size from when it started.

`start --scale=2` runs the desktop at the scale of a high-density screen, so videos and screenshots
have twice the pixels each way. Points stay the window's own: at scale 2, a screenshot's pixel
`240, 160` is the point `120 80`.

## Profiling

`start --profile` collects the marks GTK makes in the app, as [Sysprof](https://apps.gnome.org/Sysprof/)
does, and `marks` prints those since the last `marks`: each from the app's start, and for how long,
in milliseconds. It prints the latest 300, and says how many it left out; `--limit` prints more.

```sh
$ npx react-native drive-gtk start --profile
$ npx react-native drive-gtk type 'a'
$ npx react-native drive-gtk marks
   720.433 ms     0.436 ms  GTK Event  key-press {keyval=97, state=0x0, keycode=38 …}
   720.896 ms     0.088 ms  GTK Event  key-release {keyval=97, state=0x0, keycode=38 …}
   721.030 ms     2.310 ms  GTK Frameclock cycle
   721.034 ms     2.304 ms  GTK Frameclock paint
   721.035 ms     0.092 ms  GTK Widget snapshot
   721.127 ms     2.208 ms  GTK Widget render
   723.568 ms     0.000 ms  GTK Presented window
```

`Event` is an input event the app handled. `Frameclock cycle` is a frame, with its `update`,
`layout` and `paint`, and `Presented window` when the desktop showed it: here, the key press showed
3 milliseconds after the app had it. The other marks time what GTK did to start and draw, such as
loading the theme or compiling the renderer's shaders. `marks --all` adds GLib's: each source its
main loop dispatched, which costs the app a little time while it profiles.

The desktop draws with a software renderer, so the times are for comparing with each other, such as
before and after a change, rather than with what a screen shows. Marks don't say which window they
belong to: with several windows open, their frames mix.

## The desktop

The desktop is 1920 by 1080, with GNOME's fonts and default settings, and draws without your GPU.
So what the app shows depends neither on your desktop nor on your machine. A session nobody drives
for an hour stops. Each app has a desktop of its own, so agents working on different apps never
drive each other's.

The automation tool answers the desktop's portals itself. `desktop` shows the notifications and the file
dialog the app shows. `press-notification` presses a notification or its button, and
`choose-files` or `cancel-file-chooser` answers the file dialog. `low-memory-warning` warns the
app that memory is low, which `AppState` reports as `memoryWarning`. `copy` copies text to the
clipboard, as another app does, for the app to paste, and `clipboard` prints the text the app
copied, as another app pastes it, so a Copy button can be checked without pasting.

The app keeps what it stores where `npm run gtk` keeps it, so it has your development data, such as
a signed-in account. Stop the app `npm run gtk` runs before `start`, as two of them would share
those files.
