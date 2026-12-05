import {Platform as GtkPlatform} from '@react-native-gtk/gtk/components';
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

test("the components entry's Platform is React Native's, which knows gtk's key", () => {
  expect(GtkPlatform).toBe(Platform);
  expect(GtkPlatform.select({gtk: 'gtk', default: 'other'})).toBe('gtk');
});

test("has a desktop's window", () => {
  expect(Dimensions.get('window')).toEqual({width: 800, height: 600, scale: 1, fontScale: 1});
  expect(PixelRatio.get()).toBe(1);
});
