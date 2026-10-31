import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// Routes without a root layout, in ../routes-plain, with no header bar: the
// router's Slot shows them. Run with the Adwaita package.
const context: RouteContext = (require as any).context(
  '../routes-plain',
  true,
  /\.tsx$/,
);

export default function RouterPlainScreen() {
  return <RouterRoot context={context} />;
}
