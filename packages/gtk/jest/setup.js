/**
 * The gtk package's mocks, which @react-native-gtk/jest-preset loads after
 * React Native's: of the native modules and components the host has that
 * upstream's setup doesn't mock, or mocks with another spec. A component's mock
 * renders what a person perceives, so that React Native Testing Library finds
 * it by its text, role, name and state, and a press does what a click does.
 */

'use strict';

jest.mock('react-native/Libraries/Utilities/NativePlatformConstantsGtk', () =>
  require('./NativePlatformConstants'),
);
jest.mock('react-native/Libraries/Utilities/NativeDeviceInfo', () => require('./NativeDeviceInfo'));
jest.mock('../src/NativeGtkWindow', () => require('./NativeGtkWindow'));

jest.mock('../src/ShortcutsNativeComponent', () => require('./GtkShortcuts'));
jest.mock('../src/TitleBarNativeComponent', () => require('./GtkTitleBar'));
