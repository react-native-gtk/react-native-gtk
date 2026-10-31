import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// Tabs as the root layout, in ../routes-tabs, which list only the app's pages,
// not the router's +not-found. Run with the Adwaita package.
const context: RouteContext = (require as any).context(
  '../routes-tabs',
  true,
  /\.tsx$/,
);

export default function RouterTabsScreen() {
  return <RouterRoot context={context} />;
}
