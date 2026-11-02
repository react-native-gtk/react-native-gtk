---
title: File system
description: The app's own directories, with expo-file-system's API.
---

`@react-native-gtk/file-system` gives an app its own directories, with
[expo-file-system](https://docs.expo.dev/versions/latest/sdk/filesystem/)'s API. So far it has
`Paths` and `Directory`. Reading and writing files comes next, then picking them.

```sh
npm install @react-native-gtk/file-system
```

It's a native package, which `npm run gtk` links into the app.

```tsx
import {Directory, Paths} from '@react-native-gtk/file-system';

const database = new Directory(Paths.document, 'database');
database.create({idempotent: true});
```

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

## Directory

A directory, which need not exist yet. Make one from a `file://` URI or another `Directory`, then
the names in it: `new Directory(Paths.cache, 'thumbnails', 'large')`.

| | |
| --- | --- |
| `uri` | Its `file://` URI, which ends in a slash. |
| `name` | Its name. |
| `exists` | Whether it exists, as a directory. |
| `create(options)` | Makes it. It throws if anything is already there, unless `idempotent` is true and that's a directory, or if the directory it's in is missing, unless `intermediates` is true. |

A library that takes a path, such as a database's, gets it from the URI:
`decodeURIComponent(directory.uri.slice('file://'.length))`.

## Native packages

A native package finds the same directories with `rngtk::appDataDirectory()` and
`rngtk::appCacheDirectory()`, in `<rngtk/AppDirectories.h>`.
