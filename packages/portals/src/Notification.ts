import NativeNotification, {
  type NotificationButton,
  type NotificationContent,
  type NotificationResponse,
} from './NativeNotification';

export type {NotificationButton, NotificationContent, NotificationResponse};

let listening = false;

// The desktop's notifications, through its Notification portal. An ID is the
// app's own: adding with the same ID replaces the notification, and a
// response says which notification it was by its ID.
export const Notification = {
  // Shows a notification, or replaces the one with the same ID. Rejects
  // with the portal's message if it refuses it, or if the desktop has no
  // portal.
  add(id: string, notification: NotificationContent): Promise<void> {
    return NativeNotification.add(id, notification);
  },
  // Withdraws the notification with the ID. Nothing happens if it's gone.
  remove(id: string): void {
    NativeNotification.remove(id);
  },
  // Calls `listener` with what the user presses: `action` is 'default' for
  // the notification itself, or a button's action. The responses that came
  // before the app's first listener, such as the press that opened the app,
  // come to it then.
  addResponseListener(listener: (response: NotificationResponse) => void): {remove(): void} {
    const subscription = NativeNotification.onResponse(listener);
    if (!listening) {
      listening = true;
      NativeNotification.startListening();
    }
    return subscription;
  },
};
