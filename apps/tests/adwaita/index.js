// Each screen is a separate app, which the host runs by name: the Adwaita
// package's, then some of the core tests', in an Adwaita app.
import {AppRegistry} from 'react-native';
import Alerts from '../screens/Alerts';
import Appearance from '../screens/Appearance';
import Buttons from '../screens/Buttons';
import ContextMenus from '../screens/ContextMenus';
import Controls from '../screens/Controls';
import Entries from '../screens/Entries';
import MenuButtons from '../screens/MenuButtons';
import PlatformColors from '../screens/PlatformColors';
import TextInput from '../screens/TextInput';
import TextSelection from '../screens/TextSelection';
import HeaderBarScreen from './screens/HeaderBarScreen';
import HeaderBarSlotsScreen from './screens/HeaderBarSlotsScreen';
import HeaderBarSwitchScreen from './screens/HeaderBarSwitchScreen';
import HeaderBarTitleScreen from './screens/HeaderBarTitleScreen';
import IconsScreen from './screens/IconsScreen';
import ListBoxScreen from './screens/ListBoxScreen';
import LayoutChurnScreen from './screens/LayoutChurnScreen';
import NavigationScreen from './screens/NavigationScreen';
import ActionRowScreen from './screens/ActionRowScreen';
import AvatarScreen from './screens/AvatarScreen';
import BoxedListScreen from './screens/BoxedListScreen';
import PlacedViewsScreen from './screens/PlacedViewsScreen';
import RouterConformanceScreen from './screens/RouterConformanceScreen';
import RouterHomeScreen from './screens/RouterHomeScreen';
import RouterPlainScreen from './screens/RouterPlainScreen';
import RouterScreen from './screens/RouterScreen';
import RouterSidebarContentScreen, {
  RouterSidebarContentCollapsedScreen,
} from './screens/RouterSidebarContentScreen';
import RouterSidebarScreen from './screens/RouterSidebarScreen';
import RouterStartScreen from './screens/RouterStartScreen';
import RouterTabsScreen from './screens/RouterTabsScreen';
import SidebarScreen from './screens/SidebarScreen';
import SidebarSlotsScreen from './screens/SidebarSlotsScreen';
import SidebarWidthScreen from './screens/SidebarWidthScreen';
import SpinnerScreen from './screens/SpinnerScreen';
import StackScreen from './screens/StackScreen';
import StatusPageScreen from './screens/StatusPageScreen';
import TabsScreen from './screens/TabsScreen';
import ToolbarBarsScreen from './screens/ToolbarBarsScreen';
import ToolbarScreen from './screens/ToolbarScreen';
import TypographyScreen from './screens/TypographyScreen';
import ViewStackScreen from './screens/ViewStackScreen';

const screens = {
  ActionRow: ActionRowScreen,
  Avatar: AvatarScreen,
  BoxedList: BoxedListScreen,
  HeaderBar: HeaderBarScreen,
  HeaderBarSlots: HeaderBarSlotsScreen,
  HeaderBarSwitch: HeaderBarSwitchScreen,
  HeaderBarTitle: HeaderBarTitleScreen,
  Icons: IconsScreen,
  LayoutChurn: LayoutChurnScreen,
  ListBox: ListBoxScreen,
  Navigation: NavigationScreen,
  PlacedViews: PlacedViewsScreen,
  Router: RouterScreen,
  RouterConformance: RouterConformanceScreen,
  RouterHome: RouterHomeScreen,
  RouterPlain: RouterPlainScreen,
  RouterSidebar: RouterSidebarScreen,
  RouterSidebarContent: RouterSidebarContentScreen,
  RouterSidebarContentCollapsed: RouterSidebarContentCollapsedScreen,
  RouterStart: RouterStartScreen,
  RouterTabs: RouterTabsScreen,
  Sidebar: SidebarScreen,
  SidebarSlots: SidebarSlotsScreen,
  SidebarWidth: SidebarWidthScreen,
  Spinner: SpinnerScreen,
  Stack: StackScreen,
  StatusPage: StatusPageScreen,
  Tabs: TabsScreen,
  Toolbar: ToolbarScreen,
  ToolbarBars: ToolbarBarsScreen,
  Typography: TypographyScreen,
  ViewStack: ViewStackScreen,
  Alerts,
  Appearance,
  Buttons,
  MenuButtons,
  ContextMenus,
  Controls,
  Entries,
  PlatformColors,
  TextInput,
  TextSelection,
};

for (const [name, Screen] of Object.entries(screens)) {
  AppRegistry.registerComponent(name, () => Screen);
}
