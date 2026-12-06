---
title: Portals
description: The desktop's portals, starting with notifications.
---

`@react-native-gtk/portals` gives an app freedesktop's
[portals](https://flatpak.github.io/xdg-desktop-portal/), which GNOME and the other desktops
answer, in Flatpak and out of it. So far it has notifications: showing, replacing and
withdrawing them, and what the user pressed. Running in the background comes next.

```sh
npm install @react-native-gtk/portals
```

It's a native package, which `npm run gtk` links into the app. It uses libportal, which GNOME's
runtime has, so the app's Flatpak manifest needs nothing more. [Its API reference](/api/portals/)
has each method and option.

```tsx
import {Notification} from '@react-native-gtk/portals';

await Notification.add('chat-42', {
  title: 'Ada',
  body: 'Are we still on for lunch?',
  priority: 'high',
  buttons: [{label: 'Mark as Read', action: 'mark-read'}],
});

Notification.remove('chat-42');

const subscription = Notification.addResponseListener(({id, action}) => {
  if (action === 'default') {
    router.push(`/chats/${id.slice('chat-'.length)}`);
  }
});
```

## Notification

| | |
| --- | --- |
| `add(id, notification)` | Shows the notification, or replaces the app's with the same ID, where it is. Resolves once the desktop has taken it. Rejects with the portal's message if it refuses it, or if the desktop has no portal. |
| `remove(id)` | Withdraws the notification with the ID. Nothing happens if it's gone. |
| `addResponseListener(listener)` | Calls `listener` with what the user presses, `{id, action}`, and returns a subscription to `remove()`. |

The ID is the app's own: it names the notification, so a chat's ID can name its chat.

| Option | |
| --- | --- |
| `title` | What it is about, in a line, such as the sender's name. |
| `body` | What it says, under the title. |
| `priority` | `'low'`, `'normal'`, `'high'` or `'urgent'`: how the desktop shows it. `'normal'` without it. GNOME shows an urgent one until it's dismissed. |
| `buttons` | Its buttons, in order: each a `label`, and the `action` a response to it says, anything but `'default'`. |

## Responses

A response's `action` is `'default'` when the user pressed the notification itself, which also
shows the app's window, or a button's `action`. The desktop withdraws the notification as it's
pressed.

Responses wait for the app's first listener: the press that opened the app, and any before
JavaScript listened, come to it then. Add the listener where the app starts, such as its root
layout, and keep it.

A press while the app isn't running opens it, as the desktop starts it for the response. A
button's press then shows its window too, as the app's JavaScript runs only with one.

The desktop shows notifications only from an app it knows: one whose desktop file is installed
under its application ID, as Flatpak installs an app's. Otherwise GNOME drops them, and `add`
still resolves, as the portal doesn't say.

## Testing

[`drive-gtk`](/guides/flatpak/#driving-it) answers the Notification portal itself, on the app's
own desktop: `desktop` lists the notifications the app shows, and `press-notification` presses
one, as a person does.

In the app's [Jest tests](/guides/testing-apps/#files-notifications-and-video), the desktop is
`@react-native-gtk/portals/jest`'s, in memory.
