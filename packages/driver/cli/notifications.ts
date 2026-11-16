/**
 * Notifications as text, as `drive-gtk notifications` prints them and the
 * screenshot tests' references keep them: a notification's id, its title,
 * and its priority unless normal, then, indented, its body, what pressing it
 * does, and each button.
 */

import type {NotificationAction, NotificationInfo} from '../protocol.ts';

export function notificationsText(notifications: NotificationInfo[]): string {
  const action = ({name, target}: NotificationAction) =>
    target == null ? name : `${name} ${target}`;
  return notifications
    .map(({id, title, body, priority, defaultAction, buttons}) =>
      [
        `${id} ${JSON.stringify(title)}${priority === 'normal' ? '' : ` ${priority}`}`,
        ...(body != null ? [`  ${JSON.stringify(body)}`] : []),
        ...(defaultAction != null ? [`  pressed: ${action(defaultAction)}`] : []),
        ...buttons.map(
          button => `  button ${JSON.stringify(button.label)}: ${action(button.action)}`,
        ),
      ]
        .map(line => `${line}\n`)
        .join(''),
    )
    .join('');
}
