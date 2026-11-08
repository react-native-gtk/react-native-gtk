// Each screen is a separate app, which the host runs by name.
import {AppRegistry} from 'react-native';
import Accessibility from './screens/Accessibility';
import Alerts from './screens/Alerts';
import Animations from './screens/Animations';
import Appearance from './screens/Appearance';
import ChatLists from './screens/ChatLists';
import Components from './screens/Components';
import ContextMenus from './screens/ContextMenus';
import Buttons from './screens/Buttons';
import Controls from './screens/Controls';
import Entries from './screens/Entries';
import FileSystem from './screens/FileSystem';
import IconsGtk from './screens/IconsGtk';
import PlatformColors from './screens/PlatformColors';
import DevSupport from './screens/DevSupport';
import Drag from './screens/Drag';
import Effects from './screens/Effects';
import Focus from './screens/Focus';
import Hover from './screens/Hover';
import Images from './screens/Images';
import LinkedPackage from './screens/LinkedPackage';
import LinkingScreen from './screens/LinkingScreen';
import Locale from './screens/Locale';
import MenuButtons from './screens/MenuButtons';
import ModalScreen from './screens/ModalScreen';
import Network from './screens/Network';
import PointerEvents from './screens/PointerEvents';
import IconColors from './screens/IconColors';
import Reload from './screens/Reload';
import ScrollViewLists from './screens/ScrollViewLists';
import ScrollViewOptions from './screens/ScrollViewOptions';
import ScrollViewScreen from './screens/ScrollViewScreen';
import Shadows from './screens/Shadows';
import Text from './screens/Text';
import TextInput from './screens/TextInput';
import TextInputContentSize from './screens/TextInputContentSize';
import ManyImages from './screens/ManyImages';
import TextSelection from './screens/TextSelection';
import Touch from './screens/Touch';
import Transforms from './screens/Transforms';
import Views from './screens/Views';
import Window from './screens/Window';
import WindowFocus from './screens/WindowFocus';

const screens = {
  Accessibility,
  Alerts,
  Animations,
  Appearance,
  ChatLists,
  Components,
  ContextMenus,
  Buttons,
  Controls,
  Entries,
  FileSystem,
  IconsGtk,
  PlatformColors,
  DevSupport,
  Drag,
  Effects,
  Focus,
  Hover,
  Images,
  LinkedPackage,
  Linking: LinkingScreen,
  Locale,
  MenuButtons,
  Modal: ModalScreen,
  Network,
  PointerEvents,
  IconColors,
  Reload,
  ScrollView: ScrollViewScreen,
  ScrollViewLists,
  ScrollViewOptions,
  Shadows,
  Text,
  TextInput,
  TextInputContentSize,
  ManyImages,
  TextSelection,
  Touch,
  Transforms,
  Views,
  Window,
  WindowFocus,
};

for (const [name, Screen] of Object.entries(screens)) {
  AppRegistry.registerComponent(name, () => Screen);
}
