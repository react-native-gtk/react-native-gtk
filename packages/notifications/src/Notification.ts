import NativeNotification, {type NotificationButton} from './NativeNotification';

export type {NotificationButton};

/** A notification, as {@link Notification.add} shows it. */
export type NotificationContent = {
  /** What it's about, in a line, such as the sender's name. */
  title: string;
  /** What it says, under the title. */
  body?: string;
  /**
   * How urgent it is, which decides how the desktop shows it. GNOME shows an
   * urgent one until it's dismissed.
   *
   * @default 'normal'
   */
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  /** Its buttons, in order. */
  buttons?: NotificationButton[];
  /**
   * What the app needs once it's pressed, such as the chat it's about, which
   * its responses give back. It's sent as JSON, so it holds what JSON holds,
   * and the desktop keeps it while the notification shows, so it comes even
   * when a press starts the app. Keep it small: IDs, not whole messages.
   */
  data?: Record<string, unknown>;
};

/** What the user pressed, which {@link Notification.addResponseListener}'s listener gets. */
export type NotificationResponse = {
  /** The ID of the notification. */
  id: string;
  /**
   * `'default'` for the notification itself, which also shows the app's
   * window, or the `action` of the button.
   */
  action: string;
  /** The notification's `data`, or an empty object if it has none. */
  data: Record<string, unknown>;
};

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
 *   data: {chatId: 42},
 * });
 *
 * const subscription = Notification.addResponseListener(({action, data}) => {
 *   if (action === 'default') {
 *     router.push(`/chats/${data.chatId}`);
 *   }
 * });
 * ```
 */
export const Notification = {
  /**
   * Shows a notification, or replaces the app's with the same ID, where it
   * is. Resolves once the desktop has taken it, and rejects with the
   * portal's message if it refuses it, or if the desktop has no portal, and
   * with JSON's if its `data` isn't JSON.
   *
   * @param id The app's own ID for it, such as `'chat-42'`.
   * @param notification What it shows.
   */
  async add(id: string, notification: NotificationContent): Promise<void> {
    const {data, ...content} = notification;
    return NativeNotification.add(
      id,
      data === undefined ? content : {...content, data: JSON.stringify(data)},
    );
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
    const subscription = NativeNotification.onResponse(({id, action, data}) =>
      listener({id, action, data: data === '' ? {} : JSON.parse(data)}),
    );
    NativeNotification.startListening();
    return subscription;
  },
};
