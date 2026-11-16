import NativeNotification, {type NotificationContent} from './NativeNotification';

export type {NotificationContent};

// The desktop's notifications, through its Notification portal. An ID is the
// app's own: adding with the same ID replaces the notification.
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
};
