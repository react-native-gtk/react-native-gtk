import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// Routes in ../routes-windows, in windows of their own: each window this
// screen shows has a router of its own, as the router's entry gives the app.
// Run with the Adwaita package.
const context: RouteContext = (require as any).context('../routes-windows', true, /\.tsx$/);

export default function RouterWindowsScreen({initialHref}: {initialHref?: string}) {
  return <RouterRoot context={context} appKey="RouterWindows" initialHref={initialHref} />;
}
