import {Clipboard} from '@react-native-gtk/clipboard';
import {clipboardText, copyFromOtherApp} from '@react-native-gtk/clipboard/jest';

test('pastes what the app copied', async () => {
  expect(clipboardText()).toBeNull();
  expect(await Clipboard.hasString()).toBe(false);
  expect(await Clipboard.getString()).toBeNull();
  Clipboard.setString('Hello');
  expect(clipboardText()).toBe('Hello');
  expect(await Clipboard.hasString()).toBe(true);
  expect(await Clipboard.getString()).toBe('Hello');
});

test('pastes what another app copied, and nothing once it copies what is not text', async () => {
  await copyFromOtherApp('From elsewhere');
  expect(await Clipboard.getString()).toBe('From elsewhere');
  await copyFromOtherApp(null);
  expect(await Clipboard.hasString()).toBe(false);
  expect(await Clipboard.getString()).toBeNull();
});

test('tells listeners of each change until they are removed', async () => {
  const listener = jest.fn();
  const subscription = Clipboard.addListener(listener);
  Clipboard.setString('Hello');
  expect(listener).toHaveBeenLastCalledWith({hasString: true});
  await copyFromOtherApp(null);
  expect(listener).toHaveBeenLastCalledWith({hasString: false});
  subscription.remove();
  await copyFromOtherApp('Again');
  expect(listener).toHaveBeenCalledTimes(2);
});

// After the tests above copied, as each test starts as a new app does.
test('starts each test with nothing on the clipboard', async () => {
  expect(await Clipboard.getString()).toBeNull();
});
