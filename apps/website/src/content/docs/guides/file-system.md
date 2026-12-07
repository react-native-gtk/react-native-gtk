---
title: File system
description: Read and write files, in the app's own directories and the ones the user picks.
---

`@react-native-gtk/file-system` reads and writes files, gives the app its own directories, and
asks the user for files with the desktop's file dialog.

```sh
npm install @react-native-gtk/file-system
```

```tsx
import {Directory, File, Paths} from '@react-native-gtk/file-system';

const notes = new Directory(Paths.document, 'notes');
notes.create({idempotent: true});

const today = new File(notes, 'today.md');
await today.write('# Today\n');
const text = await today.text();
```

A `File` or a `Directory` names a place, which need not exist yet. What's quick, such as whether a
file exists, is synchronous. Reading, writing and copying run on a thread of their own, and give a
promise. Writing replaces the whole file at once, so a reader never sees half of it.
[`File`](/api/file-system/file/) and [`Directory`](/api/file-system/directory/) have every method.

## Picking files

The user picks the files the app opens, and where it saves, in the desktop's file dialog:

```tsx
const image = await File.pick({
  title: 'Open Image',
  filters: [{name: 'Images', types: ['image/*']}],
});
const bytes = await image?.bytes();

const report = await File.pickSave({name: 'report.md'});
await report?.write('# Report\n');
```

Each gives `null` if the user cancels. `File.pickMany` and `Directory.pick` are the others. The app
needs no permission for what the user picks, and gets only that: keep the `File`, not a path, to
open it again.

## The app's directories

| | |
| --- | --- |
| `Paths.document` | Files the app keeps |
| `Paths.cache` | Files the app can make again, which the user may delete |

They're the app's own, named by its application ID, and exist when it starts. A library that takes
a path, such as a database's, gets it from the URI:
`decodeURIComponent(directory.uri.slice('file://'.length))`.

## As the app closes

What the app writes once `AppState` says it's in the `background` is written before the app ends:

```ts
AppState.addEventListener('change', async state => {
  if (state === 'background') {
    await new File(Paths.document, 'draft.txt').write(draft);
  }
});
```

A native package finds the same directories with `rngtk::appDataDirectory()` and
`rngtk::appCacheDirectory()`, in `<rngtk/AppDirectories.h>`.
