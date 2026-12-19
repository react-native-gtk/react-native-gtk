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
jest.mock('../components/svg/NativeGtkIcons', () => require('./NativeGtkIcons'));
jest.mock('../components/window/NativeGtkWindow', () => require('./NativeGtkWindow'));

jest.mock('../components/button/ButtonNativeComponent', () => require('./GtkButton'));
jest.mock('../components/context-menu/ContextMenuNativeComponent', () =>
  require('./GtkContextMenu'),
);
jest.mock('../components/drop-down/DropDownNativeComponent', () => ({
  __esModule: true,
  default: require('./GtkDropDown').default,
  // Its value prop chooses its item already.
  Commands: {setValue() {}},
}));
jest.mock('../components/list-box/ListBoxNativeComponent', () => ({
  __esModule: true,
  default: require('./GtkListBox').default,
  // Its rows' selected props select them already.
  Commands: {applySelection() {}},
}));
jest.mock('../components/list-box/ListBoxRowNativeComponent', () => require('./GtkListBoxRow'));
jest.mock('../components/menu-button/MenuButtonNativeComponent', () => ({
  __esModule: true,
  default: require('./GtkMenuButton').default,
  Commands: require('./GtkMenuButton').menuButtonCommands,
}));
jest.mock('../components/popover/PopoverNativeComponent', () => ({
  __esModule: true,
  default: require('./GtkPopover').default,
  // It shows as its props say.
  Commands: {setVisible() {}},
}));
jest.mock('../components/shortcuts/ShortcutsNativeComponent', () => require('./GtkShortcuts'));
jest.mock('../components/svg/SvgNativeComponent', () => require('./GtkSvg'));
jest.mock('../components/title-bar/TitleBarNativeComponent', () => require('./GtkTitleBar'));
