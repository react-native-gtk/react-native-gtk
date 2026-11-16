---
title: Portals
description: The desktop's portals, starting with notifications.
---

`@react-native-gtk/portals` gives an app freedesktop's
[portals](https://flatpak.github.io/xdg-desktop-portal/), which GNOME and the other desktops
answer, in Flatpak and out of it. So far it has notifications: showing, replacing and
withdrawing them. Learning what the user pressed comes next, then running in the background.

```sh
npm install @react-native-gtk/portals
```

It's a native package, which `npm run gtk` links into the app. It uses libportal, which GNOME's
runtime has, so the app's Flatpak manifest needs nothing more.

```tsx
import {Notification} from '@react-native-gtk/portals';

await Notification.add('chat-42', {
  title: 'Ada',
  body: 'Are we still on for lunch?',
  priority: 'high',
});

Notification.remove('chat-42');
```

## Notification

| | |
| --- | --- |
| `add(id, notification)` | Shows the notification, or replaces the app's with the same ID, where it is. Resolves once the desktop has taken it. Rejects with the portal's message if it refuses it, or if the desktop has no portal. |
| `remove(id)` | Withdraws the notification with the ID. Nothing happens if it's gone. |

The ID is the app's own: it names the notification, so a chat's ID can name its chat.

| Option | |
| --- | --- |
| `title` | What it is about, in a line, such as the sender's name. |
| `body` | What it says, under the title. |
| `priority` | `'low'`, `'normal'`, `'high'` or `'urgent'`: how the desktop shows it. `'normal'` without it. GNOME shows an urgent one until it's dismissed. |

The desktop shows notifications only from an app it knows: one whose desktop file is installed
under its application ID, as Flatpak installs an app's. Otherwise GNOME drops them, and `add`
still resolves, as the portal doesn't say.

## Testing

[`drive-gtk`](/guides/flatpak/#driving-it) answers the Notification portal itself, on the app's
own desktop: `notifications` lists what the app shows, and `press-notification` presses one, as
a person does.
