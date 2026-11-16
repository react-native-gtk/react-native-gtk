/**
 * A file dialog as text, as `drive-gtk file-chooser` prints it and the
 * screenshot tests' references keep it: whether it opens or saves, its
 * title, and, indented, each of what the app asked for that it has.
 */

import type {FileChooserInfo} from '../protocol.ts';

export function fileChooserText(dialog: FileChooserInfo | null): string {
  if (dialog == null) {
    return 'no file dialog\n';
  }
  const {kind, title, acceptLabel, multiple, directory, filters} = dialog;
  return [
    `${kind} ${JSON.stringify(title)}`,
    ...(directory ? ['  a directory'] : []),
    ...(multiple ? ['  several'] : []),
    ...(acceptLabel != null ? [`  button ${JSON.stringify(acceptLabel)}`] : []),
    ...filters.map(
      filter =>
        `  filter ${JSON.stringify(filter.name)}: ${filter.patterns.join(' ')}` +
        (filter.name === dialog.currentFilter ? ' (current)' : ''),
    ),
    ...(dialog.currentFolder != null ? [`  in ${dialog.currentFolder}`] : []),
    ...(dialog.currentName != null ? [`  name ${JSON.stringify(dialog.currentName)}`] : []),
  ]
    .map(line => `${line}\n`)
    .join('');
}
