import NativeNotification, {
  type NotificationButton,
  type NotificationContent,
  type NotificationResponse,
} from './NativeNotification';

export type {NotificationButton, NotificationContent, NotificationResponse};

let listening = false;

/**
 * The desktop's notifications, through its Notification portal, in Flatpak
 * and out of it. An ID is the app's own: it names the notification, so a
 * chat's ID can name its chat. Adding with the same ID replaces the
 * notification, and a response says which it was by its ID.
 *
 * The desktop shows notifications only from an app it knows: one whose
 * desktop file is installed under its application ID, as Flatpak installs an
 * app's. Otherwise GNOME drops them, and `add` still resolves, as the portal
 * doesn't say.
 *
 * @example
 * ```tsx
 * await Notification.add('chat-42', {
 *   title: 'Ada',
 *   body: 'Are we still on for lunch?',
 *   priority: 'high',
 *   buttons: [{label: 'Mark as Read', action: 'mark-read'}],
 * });
 *
 * const subscription = Notification.addResponseListener(({id, action}) => {
 *   if (action === 'default') {
 *     router.push(`/chats/${id.slice('chat-'.length)}`);
 *   }
 * });
 * ```
 */
export const Notification = {
  /**
   * Shows a notification, or replaces the app's with the same ID, where it
   * is. Resolves once the desktop has taken it, and rejects with the
   * portal's message if it refuses it, or if the desktop has no portal.
   *
   * @param id The app's own ID for it, such as `'chat-42'`.
   * @param notification What it shows.
   */
  add(id: string, notification: NotificationContent): Promise<void> {
    return NativeNotification.add(id, notification);
  },
  /**
   * Withdraws the notification with the ID. Nothing happens if it's gone.
   *
   * @param id The ID it was added with.
   */
  remove(id: string): void {
    NativeNotification.remove(id);
  },
  /**
   * Calls `listener` with what the user presses. The desktop withdraws the
   * notification as it's pressed. The responses that came before the app's
   * first listener, such as the press that opened the app, come to it then:
   * add it where the app starts, such as its root layout, and keep it.
   *
   * @param listener Called with each response.
   * @returns A subscription, whose `remove()` stops it.
   */
  addResponseListener(listener: (response: NotificationResponse) => void): {remove(): void} {
    const subscription = NativeNotification.onResponse(listener);
    if (!listening) {
      listening = true;
      NativeNotification.startListening();
    }
    return subscription;
  },
};
