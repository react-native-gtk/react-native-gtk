// Each screen is a separate app, which the host runs by name: the Adwaita
// package's, by the name of its file in screens/, then some of the core
// tests', in an Adwaita app.
import {AppRegistry} from 'react-native';
import Alerts from '../screens/Alerts';
import Appearance from '../screens/Appearance';
import Buttons from '../screens/Buttons';
import ContextMenus from '../screens/ContextMenus';
import Controls from '../screens/Controls';
import DropDowns from '../screens/DropDowns';
import Entries from '../screens/Entries';
import MenuButtons from '../screens/MenuButtons';
import PlatformColors from '../screens/PlatformColors';
import Popovers from '../screens/Popovers';
import TextInput from '../screens/TextInput';
import TextSelection from '../screens/TextSelection';

const screens = require.context('./screens', false, /\.tsx$/);
for (const file of screens.keys()) {
  const name = file.replace(/^\.\/(.*)\.tsx$/, '$1');
  AppRegistry.registerComponent(name, () => screens(file).default);
}

const coreScreens = {
  Alerts,
  Appearance,
  Buttons,
  ContextMenus,
  Controls,
  DropDowns,
  Entries,
  MenuButtons,
  PlatformColors,
  Popovers,
  TextInput,
  TextSelection,
};
for (const [name, Screen] of Object.entries(coreScreens)) {
  AppRegistry.registerComponent(name, () => Screen);
}
