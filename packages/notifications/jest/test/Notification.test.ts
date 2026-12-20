import {Notification} from '@react-native-gtk/notifications';
import {notifications, pressNotification} from '@react-native-gtk/notifications/jest';

test('shows what the app sent, and what it withdrew', async () => {
  await Notification.add('message', {title: 'Ada', body: 'Hi!'});
  await Notification.add('call', {title: 'Grace', priority: 'urgent'});
  await Notification.add('message', {title: 'Ada', body: 'Are you there?'});
  Notification.remove('call');
  expect(notifications()).toEqual([{id: 'message', title: 'Ada', body: 'Are you there?'}]);
});

test('presses a notification and its buttons, which the app hears once it listens', async () => {
  expect(notifications()).toEqual([]);
  await Notification.add('message', {
    title: 'Ada',
    buttons: [{label: 'Reply', action: 'reply'}],
  });
  await pressNotification('message', 'reply');
  expect(notifications()).toEqual([]);

  const listener = jest.fn();
  Notification.addResponseListener(listener);
  expect(listener).toHaveBeenCalledWith({id: 'message', action: 'reply'});

  await Notification.add('other', {title: 'Grace'});
  await pressNotification('other');
  expect(listener).toHaveBeenLastCalledWith({id: 'other', action: 'default'});
  await expect(pressNotification('other')).rejects.toThrow('No notification');
});
