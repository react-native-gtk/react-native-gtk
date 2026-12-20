import {type CodegenTypes, type TurboModule, TurboModuleRegistry} from 'react-native';

/** A button on a notification. */
export type NotificationButton = {
  /** What it says. */
  label: string;
  /** What a response to it says, the app's own: anything but `'default'`. */
  action: string;
};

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
};

export interface Spec extends TurboModule {
  // Shows the notification, or replaces the app's with the same ID.
  // Rejects with the portal's message if it refuses it, or isn't there.
  add(id: string, notification: NotificationContent): Promise<void>;
  // Withdraws the app's notification with the ID, if it shows.
  remove(id: string): void;
  // What the user pressed, once JavaScript listens.
  readonly onResponse: CodegenTypes.EventEmitter<NotificationResponse>;
  // Says JavaScript listens, as each listener is added: the responses kept
  // until now come, then each as it comes.
  startListening(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Notification');
