// Each screen is a separate app, which the host runs by name.
import {AppRegistry} from 'react-native';
import Accessibility from './screens/Accessibility';
import Alerts from './screens/Alerts';
import Animations from './screens/Animations';
import Appearance from './screens/Appearance';
import Controls from './screens/Controls';
import DevSupport from './screens/DevSupport';
import Focus from './screens/Focus';
import HeaderBarScreen from './screens/HeaderBarScreen';
import HeaderBarSwitchScreen from './screens/HeaderBarSwitchScreen';
import Hover from './screens/Hover';
import Images from './screens/Images';
import LinkedPackage from './screens/LinkedPackage';
import LinkingScreen from './screens/LinkingScreen';
import ModalScreen from './screens/ModalScreen';
import NavigationScreen from './screens/NavigationScreen';
import Network from './screens/Network';
import PointerEvents from './screens/PointerEvents';
import Reload from './screens/Reload';
import ScrollViewScreen from './screens/ScrollViewScreen';
import StackScreen from './screens/StackScreen';
import ToolbarBarsScreen from './screens/ToolbarBarsScreen';
import ToolbarScreen from './screens/ToolbarScreen';
import Shadows from './screens/Shadows';
import SidebarScreen from './screens/SidebarScreen';
import TabsScreen from './screens/TabsScreen';
import Text from './screens/Text';
import TextInput from './screens/TextInput';
import Touch from './screens/Touch';
import Transforms from './screens/Transforms';
import ViewStackScreen from './screens/ViewStackScreen';
import Views from './screens/Views';
import Window from './screens/Window';

const screens = {
  Accessibility,
  Alerts,
  Animations,
  Appearance,
  Controls,
  DevSupport,
  Focus,
  HeaderBar: HeaderBarScreen,
  HeaderBarSwitch: HeaderBarSwitchScreen,
  Hover,
  Images,
  LinkedPackage,
  Linking: LinkingScreen,
  Modal: ModalScreen,
  Navigation: NavigationScreen,
  Network,
  PointerEvents,
  Reload,
  ScrollView: ScrollViewScreen,
  Stack: StackScreen,
  Tabs: TabsScreen,
  Toolbar: ToolbarScreen,
  ToolbarBars: ToolbarBarsScreen,
  Shadows,
  Sidebar: SidebarScreen,
  Text,
  TextInput,
  Touch,
  Transforms,
  ViewStack: ViewStackScreen,
  Views,
  Window,
};

for (const [name, Screen] of Object.entries(screens)) {
  AppRegistry.registerComponent(name, () => Screen);
}
