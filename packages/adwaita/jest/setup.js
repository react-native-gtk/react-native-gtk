/**
 * The Adwaita package's mocks, which @react-native-gtk/jest-preset loads after
 * the gtk package's, when the app has the package: of its fonts, and of each
 * of its components, which renders what a person perceives, as the gtk
 * package's do. A component whose widget keeps its own state, as a switch row
 * does, shows what its props say, as the widget does once the app has
 * rendered, so its commands do nothing.
 */

'use strict';

jest.mock('../src/NativeAdwaitaFonts', () => require('./NativeAdwaitaFonts'));

jest.mock('../src/ActionRowNativeComponent', () => ({
  __esModule: true,
  default: require('./Rows').AdwActionRow,
}));
jest.mock('../src/AvatarNativeComponent', () => ({
  __esModule: true,
  default: require('./Widgets').AdwAvatar,
}));
jest.mock('../src/BannerNativeComponent', () => ({
  __esModule: true,
  default: require('./Widgets').AdwBanner,
}));
jest.mock('../src/CardNativeComponent', () => ({
  __esModule: true,
  default: require('./Widgets').AdwCard,
}));
jest.mock('../src/ComboRowNativeComponent', () => ({
  __esModule: true,
  default: require('./Rows').AdwComboRow,
  Commands: {setValue() {}},
}));
jest.mock('../src/DialogNativeComponent', () => require('./Dialog'));
jest.mock('../src/HeaderBarNativeComponent', () => ({
  __esModule: true,
  default: require('./Navigation').AdwHeaderBar,
}));
jest.mock('../src/NavigationPageNativeComponent', () => ({
  __esModule: true,
  default: require('./Navigation').AdwNavigationPage,
}));
jest.mock('../src/NavigationSplitViewNativeComponent', () => ({
  __esModule: true,
  default: require('./Navigation').AdwNavigationSplitView,
  Commands: {setShowContent() {}},
}));
jest.mock('../src/NavigationViewNativeComponent', () => ({
  __esModule: true,
  default: require('./Navigation').AdwNavigationView,
}));
jest.mock('../src/PreferencesGroupNativeComponent', () => ({
  __esModule: true,
  default: require('./Preferences').AdwPreferencesGroup,
}));
jest.mock('../src/PreferencesPageNativeComponent', () => ({
  __esModule: true,
  default: require('./Preferences').AdwPreferencesPage,
}));
jest.mock('../src/SpinnerNativeComponent', () => ({
  __esModule: true,
  default: require('./Widgets').AdwSpinner,
}));
jest.mock('../src/StatusPageNativeComponent', () => ({
  __esModule: true,
  default: require('./Widgets').AdwStatusPage,
}));
jest.mock('../src/SwitchRowNativeComponent', () => ({
  __esModule: true,
  default: require('./Rows').AdwSwitchRow,
  Commands: {setValue() {}},
}));
jest.mock('../src/ToggleGroupNativeComponent', () => ({
  __esModule: true,
  default: require('./Widgets').AdwToggleGroup,
  Commands: {setActive() {}},
}));
jest.mock('../src/ToastOverlayNativeComponent', () => ({
  __esModule: true,
  default: require('./ToastOverlay').AdwToastOverlay,
  Commands: require('./ToastOverlay').ToastOverlayCommands,
}));
jest.mock('../src/ViewStackNativeComponent', () => ({
  __esModule: true,
  default: require('./ViewStack').AdwViewStack,
  Commands: {setVisiblePage() {}},
}));
jest.mock('../src/ViewStackPageNativeComponent', () => ({
  __esModule: true,
  default: require('./ViewStack').AdwViewStackPage,
}));
jest.mock('../src/ViewSwitcherBarNativeComponent', () => ({
  __esModule: true,
  default: require('./ViewStack').AdwViewSwitcherBar,
}));
jest.mock('../src/ViewSwitcherNativeComponent', () => ({
  __esModule: true,
  default: require('./ViewStack').AdwViewSwitcher,
}));
jest.mock('../src/ViewSwitcherSidebarNativeComponent', () => ({
  __esModule: true,
  default: require('./ViewStack').AdwViewSwitcherSidebar,
}));
