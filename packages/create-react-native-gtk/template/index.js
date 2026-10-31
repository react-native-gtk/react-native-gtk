import {RouterRoot} from '@react-native-gtk/router';
import {AppRegistry} from 'react-native';
import {name as appName} from './app.json';

const context = require.context('./app', true, /\.[jt]sx?$/);

AppRegistry.registerComponent(appName, () => () => (
  <RouterRoot context={context} />
));
