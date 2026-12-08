/**
 * What the app shows on the desktop as text, as `drive-gtk desktop` prints
 * it and the screenshot tests' references keep it: each notification, its
 * id, its title, and its priority unless normal, then, indented, its body,
 * what pressing it does, and each button; then the file dialog it opened,
 * whether it opens or saves, its title, and, indented, what the app asked
 * of it.
 */

import type {Desktop, FileChooserInfo, NotificationAction, NotificationInfo} from '../protocol.ts';

export function desktopText({notifications, fileChooser}: Omit<Desktop, 'settle'>): string {
  return [...notifications.flatMap(notificationLines), ...fileChooserLines(fileChooser)]
    .map(line => `${line}\n`)
    .join('');
}

function notificationLines({
  id,
  title,
  body,
  priority,
  defaultAction,
  buttons,
}: NotificationInfo): string[] {
  const action = ({name, target}: NotificationAction) =>
    target == null ? name : `${name} ${target}`;
  return [
    `${id} ${JSON.stringify(title)}${priority === 'normal' ? '' : ` ${priority}`}`,
    ...(body != null ? [`  ${JSON.stringify(body)}`] : []),
    ...(defaultAction != null ? [`  pressed: ${action(defaultAction)}`] : []),
    ...buttons.map(button => `  button ${JSON.stringify(button.label)}: ${action(button.action)}`),
  ];
}

function fileChooserLines(dialog: FileChooserInfo | null): string[] {
  if (dialog == null) {
    return [];
  }
  const {kind, title, acceptLabel, multiple, directory, filters} = dialog;
  return [
    `file dialog: ${kind} ${JSON.stringify(title)}`,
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
  ];
}
