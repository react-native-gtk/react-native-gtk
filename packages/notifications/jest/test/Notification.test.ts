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
  expect(listener).toHaveBeenCalledWith({id: 'message', action: 'reply', data: {}});

  await Notification.add('other', {title: 'Grace'});
  await pressNotification('other');
  expect(listener).toHaveBeenLastCalledWith({id: 'other', action: 'default', data: {}});
  await expect(pressNotification('other')).rejects.toThrow('No notification');
});

// After the test above listened, as each test starts as a new app does.
test('starts each test not listening, so a press waits for the listener again', async () => {
  await Notification.add('message', {title: 'Ada'});
  await pressNotification('message');
  const listener = jest.fn();
  Notification.addResponseListener(listener);
  expect(listener).toHaveBeenCalledWith({id: 'message', action: 'default', data: {}});
});

test('gives the data back with the response, as JSON holds it', async () => {
  await Notification.add('message', {title: 'Ada', data: {chatId: 42, sent: new Date(0)}});
  expect(notifications()).toEqual([
    {id: 'message', title: 'Ada', data: {chatId: 42, sent: '1970-01-01T00:00:00.000Z'}},
  ]);
  const listener = jest.fn();
  Notification.addResponseListener(listener);
  await pressNotification('message');
  expect(listener).toHaveBeenCalledWith({
    id: 'message',
    action: 'default',
    data: {chatId: 42, sent: '1970-01-01T00:00:00.000Z'},
  });
});

test("refuses data that isn't JSON", async () => {
  await expect(Notification.add('message', {title: 'Ada', data: {count: 1n}})).rejects.toThrow(
    'BigInt',
  );
  expect(notifications()).toEqual([]);
});

test("refuses a button whose action is 'default'", async () => {
  await expect(
    Notification.add('message', {title: 'Ada', buttons: [{label: 'Open', action: 'default'}]}),
  ).rejects.toThrow("can't be 'default'");
  expect(notifications()).toEqual([]);
});
