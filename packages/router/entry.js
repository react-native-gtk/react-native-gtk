// The entry of an app with file-based routing, which its package.json's main
// names, as Expo Router's apps name expo-router/entry: runs the routes in the
// app's routes directory under the app's name, with its URL schemes, all of
// which withRouter gives, in each of the app's windows, at the page the
// router opens it at.
import {AppRegistry} from 'react-native';
import {name, routes, schemes} from '@react-native-gtk/router/app';
import {RouterRoot} from './src';

AppRegistry.registerComponent(name, () => ({initialHref}) => (
  <RouterRoot context={routes} appKey={name} schemes={schemes} initialHref={initialHref} />
));
