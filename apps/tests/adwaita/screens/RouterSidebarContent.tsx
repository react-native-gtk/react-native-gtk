import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// A sidebar of the app's own as the root layout, in ../routes-sidebar-content,
// beside the window. Run with the Adwaita package.
const context: RouteContext = (require as any).context('../routes-sidebar-content', true, /\.tsx$/);

export default function RouterSidebarContentScreen() {
  return <RouterRoot context={context} />;
}
