import {Dimensions, PixelRatio, Platform} from 'react-native';

test('is gtk, with the GTK version apps require', () => {
  expect(Platform.OS).toBe('gtk');
  expect(Platform.select({android: 'android', ios: 'ios', default: 'gtk'})).toBe('gtk');
  expect(Platform.Version).toBe('4.24.0');
  expect(Platform.constants).toMatchObject({
    gtkVersion: '4.24.0',
    systemName: 'Linux',
    osVersion: null,
    desktop: null,
    isFlatpak: false,
  });
  expect(Platform.isTesting).toBe(false);
});

test("select takes gtk's key", () => {
  expect(Platform.select({gtk: 'gtk', default: 'other'})).toBe('gtk');
});

test("has a desktop's window", () => {
  expect(Dimensions.get('window')).toEqual({width: 800, height: 600, scale: 1, fontScale: 1});
  expect(PixelRatio.get()).toBe(1);
});
