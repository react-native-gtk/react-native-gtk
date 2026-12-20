import {type CodegenTypes, type TurboModule, TurboModuleRegistry} from 'react-native';

/** A button on a notification. */
export type NotificationButton = {
  /** What it says. */
  label: string;
  /** What a response to it says, the app's own: anything but `'default'`. */
  action: string;
  /**
   * Whether pressing it also shows the app's window, as pressing the
   * notification does, for a button that goes on in the app, such as Reply.
   * Otherwise the app hears the press where the user is, as for Mark as Read.
   * A press while the app isn't running opens its window either way.
   *
   * @default false
   */
  showsWindow?: boolean;
};

// A notification, as Notification.add takes it, with its data as JSON, if it
// has any.
export type Content = {
  title: string;
  body?: string;
  priority?: string;
  buttons?: NotificationButton[];
  data?: string;
};

// What the user pressed, with the notification's data as JSON, or empty if it
// has none.
export type Press = {
  id: string;
  action: string;
  data: string;
};

export interface Spec extends TurboModule {
  // Shows the notification, or replaces the app's with the same ID.
  // Rejects with the portal's message if it refuses it, or isn't there.
  add(id: string, notification: Content): Promise<void>;
  // Withdraws the app's notification with the ID, if it shows.
  remove(id: string): void;
  // What the user pressed, once JavaScript listens.
  readonly onResponse: CodegenTypes.EventEmitter<Press>;
  // Says JavaScript listens, as each listener is added: the responses kept
  // until now come, then each as it comes.
  startListening(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Notification');
