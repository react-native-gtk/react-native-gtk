// Each screen is a separate app, which the host runs by the name of its file
// in screens/: the Adwaita package's.
import {AppRegistry} from 'react-native';

const screens = require.context('./screens', false, /\.tsx$/);
for (const file of screens.keys()) {
  const name = file.replace(/^\.\/(.*)\.tsx$/, '$1');
  AppRegistry.registerComponent(name, () => screens(file).default);
}
