import {Platform} from 'react-native';

test('is gtk, with the GTK version apps require', () => {
  expect(Platform.OS).toBe('gtk');
  expect(Platform.select({android: 'android', ios: 'ios', default: 'gtk'})).toBe('gtk');
  expect(Platform.Version).toBe(42400);
});
