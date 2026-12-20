import {type CodegenTypes, type TurboModule, TurboModuleRegistry} from 'react-native';

/** A button on a notification. */
export type NotificationButton = {
  /** What it says. */
  label: string;
  /** What a response to it says, the app's own: anything but `'default'`. */
  action: string;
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
export type Response = {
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
  readonly onResponse: CodegenTypes.EventEmitter<Response>;
  // Says JavaScript listens, as each listener is added: the responses kept
  // until now come, then each as it comes.
  startListening(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Notification');
