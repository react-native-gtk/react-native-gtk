import {type CodegenTypes, type TurboModule, TurboModuleRegistry} from 'react-native';

// A button on a notification.
export type NotificationButton = {
  // What it says.
  label: string;
  // What a response to it says, the app's own: anything but 'default'.
  action: string;
};

// A notification, as the Notification portal takes it.
export type NotificationContent = {
  // What it is about, in a line, such as the sender's name.
  title: string;
  // What it says, under the title.
  body?: string;
  // How urgent it is, which decides how the desktop shows it: 'normal'
  // without it. The desktop shows an urgent one until it is dismissed.
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  // Its buttons, in order.
  buttons?: NotificationButton[];
};

// What the user pressed: the notification with the ID, itself ('default'),
// or its button with the action.
export type NotificationResponse = {
  id: string;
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
  // Says JavaScript listens: the responses kept until now come, then each
  // as it comes.
  startListening(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Notification');
