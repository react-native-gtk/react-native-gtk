---
title: File system
description: Files and directories, in the app's own directories and elsewhere.
---

`@react-native-gtk/file-system` reads and writes files, and gives an app its own directories.
Picking files with GTK's file dialog comes next.

```sh
npm install @react-native-gtk/file-system
```

It's a native package, which `npm run gtk` links into the app.

```tsx
import {Directory, File, Paths} from '@react-native-gtk/file-system';

const notes = new Directory(Paths.document, 'notes');
notes.create({idempotent: true});

const today = new File(notes, 'today.md');
await today.write('# Today\n');
const text = await today.text();
```

`File` and `Directory` name a place on the file system, which need not exist yet: neither ever
changes. What's quick to answer, such as whether a file exists or what a directory has, is
synchronous. Reading, writing and copying what files have runs on a thread of its own, so a large
file never holds up JavaScript, and gives a promise.

## The app's directories

| | Where | |
| --- | --- | --- |
| `Paths.document` | `~/.local/share/<application ID>` | Files the app keeps |
| `Paths.cache` | `~/.cache/<application ID>` | Files the app can make again, which the user may delete |

They're the app's own directories in the user's XDG base directories, as GNOME's apps keep their
files, named by the app's application ID, or its name without one. They exist when the app starts.
In Flatpak, the base directories are the app's own, so `Paths.document` is
`~/.var/app/<application ID>/data/<application ID>`, as [`npm run gtk`](/guides/flatpak/#while-developing)
runs it too, with `.Devel` after the ID.

## File

A file. Make one from a `file://` URI or a `Directory`, then the names of the directories it's in,
and its own: `new File(Paths.cache, 'thumbnails', 'cover.png')`.

| | |
| --- | --- |
| `uri` | Its `file://` URI. |
| `name` | Its name, with its extension. |
| `extension` | Its extension, with its dot, such as `.png`, or `''`. |
| `parent` | The `Directory` it's in. |
| `exists` | Whether it exists, as anything but a directory. |
| `info()` | Its `size` in bytes, its MIME `type`, guessed from its name, and when it was last `modified`, as a `Date`; or `null` if it's missing. |
| `text()` | What it has, as UTF-8 text. It rejects bytes that aren't. |
| `bytes()` | What it has, as a `Uint8Array`. |
| `write(content, options)` | Writes a string, as UTF-8, or a `Uint8Array`, making the file if it's missing. It replaces what the file had, all at once, so a reader never sees half of it, or adds to its end if `append` is true. It rejects if the directory it's in is missing. |
| `copy(destination, options)` | Copies it to a `File`, or into a `Directory` with the same name, and gives the copy. It rejects if a file is already there, unless `overwrite` is true. |
| `move(destination, options)` | Moves it, as `copy` does, and gives the `File` it is now. |
| `delete()` | Deletes it. It throws if it's missing. |

## Directory

A directory. Make one from a `file://` URI or another `Directory`, then the names in it:
`new Directory(Paths.cache, 'thumbnails', 'large')`.

| | |
| --- | --- |
| `uri` | Its `file://` URI, which ends in a slash. |
| `name` | Its name. |
| `parent` | The `Directory` it's in. |
| `exists` | Whether it exists, as a directory. |
| `create(options)` | Makes it. It throws if anything is already there, unless `idempotent` is true and that's a directory, or if the directory it's in is missing, unless `intermediates` is true. |
| `list()` | The `File`s and `Directory`s it has, sorted by name, with numbers in order: `page2` before `page10`. |
| `delete()` | Deletes it, with all it has. It throws if it's missing. |

A library that takes a path, such as a database's, gets it from the URI:
`decodeURIComponent(directory.uri.slice('file://'.length))`.

## Native packages

A native package finds the same directories with `rngtk::appDataDirectory()` and
`rngtk::appCacheDirectory()`, in `<rngtk/AppDirectories.h>`.
