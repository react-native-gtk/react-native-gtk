/**
 * The gtk package's mocks, which @react-native-gtk/jest-preset loads after
 * React Native's: of the native modules and components the host has that
 * upstream's setup doesn't mock, or mocks with another spec. A component's mock
 * renders what a person perceives, so that React Native Testing Library finds
 * it by its text, role, name and state, and a press does what a click does.
 */

'use strict';

jest.mock('../Libraries/Utilities/NativePlatformConstantsGtk', () =>
  require('./NativePlatformConstants'),
);
jest.mock('../Libraries/Utilities/NativeDeviceInfo', () => require('./NativeDeviceInfo'));
jest.mock('../svg/NativeGtkIcons', () => require('./NativeGtkIcons'));
jest.mock('../window/NativeGtkWindow', () => require('./NativeGtkWindow'));

jest.mock('../button/ButtonNativeComponent', () => require('./GtkButton'));
jest.mock('../context-menu/ContextMenuNativeComponent', () => require('./GtkContextMenu'));
jest.mock('../list-box/ListBoxNativeComponent', () => ({
  __esModule: true,
  default: require('./GtkListBox').default,
  // Its rows' selected props select them already.
  Commands: {applySelection() {}},
}));
jest.mock('../list-box/ListBoxRowNativeComponent', () => require('./GtkListBoxRow'));
jest.mock('../menu-button/MenuButtonNativeComponent', () => require('./GtkMenuButton'));
jest.mock('../shortcuts/ShortcutsNativeComponent', () => require('./GtkShortcuts'));
jest.mock('../svg/SvgNativeComponent', () => require('./GtkSvg'));
