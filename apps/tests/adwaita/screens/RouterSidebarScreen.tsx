import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// A sidebar as the root layout, in ../routes-sidebar. Run with the Adwaita
// package.
const context: RouteContext = (require as any).context(
  '../routes-sidebar',
  true,
  /\.tsx$/,
);

export default function RouterSidebarScreen() {
  return <RouterRoot context={context} />;
}
