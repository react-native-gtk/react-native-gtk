import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// Starting at a page other than the index, which redirects at once, in
// ../routes-plain. Run with the Adwaita package.
const context: RouteContext = (require as any).context(
  '../routes-plain',
  true,
  /\.tsx$/,
);

export default function RouterStartScreen() {
  return <RouterRoot context={context} initialHref="/start" />;
}
