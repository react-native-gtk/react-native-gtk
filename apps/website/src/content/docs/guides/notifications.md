---
title: Notifications
description: Send notifications, with buttons, and hear what the user pressed.
---

`@react-native-gtk/notifications` sends notifications through the desktop's portal, which GNOME and the
other desktops answer.

```sh
npm install @react-native-gtk/notifications
```

```tsx
import {Notification} from '@react-native-gtk/notifications';

await Notification.add('chat-42', {
  title: 'Ada',
  body: 'Are we still on for lunch?',
  buttons: [
    {label: 'Mark as Read', action: 'mark-read'},
    {label: 'Reply', action: 'reply', showsWindow: true},
  ],
  data: {chatId: 42},
});

Notification.remove('chat-42');
```

The ID is yours: adding a notification with the same ID replaces it. [`NotificationContent`](/api/notifications/notification/#notificationcontent)
has what a notification shows, such as its `priority`.

## Responses

```tsx
Notification.addResponseListener(({action, data}) => {
  if (action === 'default' || action === 'reply') {
    router.push(`/chats/${data.chatId}`);
  } else if (action === 'mark-read') {
    markAsRead(data.chatId);
  }
});
```

`action` is `'default'` when the user pressed the notification itself, which also shows the app's
window, or a button's `action`. A button shows the window only with `showsWindow`, for one that
goes on in the app, such as Reply: one such as Mark as Read is done where the user is. `data` is the notification's own: it goes as JSON, so it holds what
JSON holds, and the desktop keeps it while the notification shows. Keep it small, such as the IDs
the app needs to show what the notification is about.

Responses wait for the app's first listener, so add it where the app starts, such as its root
layout, and keep it. A press while the app isn't running starts it, and its response comes with its
`data`.

The desktop shows notifications only from an app it knows, whose desktop file is installed, as
Flatpak installs it. Otherwise GNOME drops them, and `add` still resolves.

## Testing

In [Jest](/guides/testing-apps/#clipboard-files-notifications-and-video), `@react-native-gtk/notifications/jest`
shows and presses notifications in memory. When you [drive the app](/guides/driving/), `desktop`
lists them and `press-notification` presses one.
