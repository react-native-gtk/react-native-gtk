import {type TurboModule, TurboModuleRegistry} from 'react-native';

// A notification, as the Notification portal takes it.
export type NotificationContent = {
  // What it is about, in a line, such as the sender's name.
  title: string;
  // What it says, under the title.
  body?: string;
  // How urgent it is, which decides how the desktop shows it: 'normal'
  // without it. The desktop shows an urgent one until it is dismissed.
  priority?: 'low' | 'normal' | 'high' | 'urgent';
};

export interface Spec extends TurboModule {
  // Shows the notification, or replaces the app's with the same ID.
  // Rejects with the portal's message if it refuses it, or isn't there.
  add(id: string, notification: NotificationContent): Promise<void>;
  // Withdraws the app's notification with the ID, if it shows.
  remove(id: string): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Notification');
