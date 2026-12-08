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
| `start` | Builds the app as `npm run gtk` does, starts Metro unless it runs, and returns once the app shows |
| `screenshot`, `tree` | Saves what the window shows, or prints its accessibility tree |
| `click`, `double-click`, `right-click`, `hover`, `drag`, `scroll` | Use the mouse at a point |
| `tap`, `long-press` | Use a finger |
| `type`, `key` | Type text, or press keys such as `Tab` and `Control+a` |
| `resize` | Resizes the window, as dragging its edge does |
| `open` | Opens a URL or a file with the app, as another app does |
| `logs` | Prints what the app logged since the last `logs` |
| `stop` | Closes the app, and the Metro `start` started |

`npx react-native drive-gtk help` lists them all. A new app's `AGENTS.md` tells agents how to use
them.

## The desktop

The desktop is 1920 by 1080, with GNOME's fonts and default settings, and draws without your GPU.
So what the app shows depends neither on your desktop nor on your machine. A session nobody drives
for an hour stops. Each app has a desktop of its own, so agents working on different apps never
drive each other's.

The automation tool answers the desktop's portals itself. `desktop` shows the notifications and the file
dialog the app shows. `press-notification` presses a notification or its button, and
`choose-files` or `cancel-file-chooser` answers the file dialog. `low-memory-warning` warns the
app that memory is low, which `AppState` reports as `memoryWarning`.

The app keeps what it stores where `npm run gtk` keeps it, so it has your development data, such as
a signed-in account. Stop the app `npm run gtk` runs before `start`, as two of them would share
those files.
