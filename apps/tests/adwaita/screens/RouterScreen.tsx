import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// File-based routing: a stack whose first screen is tabs, each with a header
// bar 46 high, then the pages in ../routes, which RouterPage lays out. Run with
// the Adwaita package.
const context: RouteContext = (require as any).context(
  '../routes',
  true,
  /\.tsx$/,
);

export default function RouterScreen() {
  return <RouterRoot context={context} />;
}
