import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The app the website's home page shows, with its code from ../routes-home:
// the search entry at (500, 87). Run with the Adwaita package.
const context: RouteContext = (require as any).context(
  '../routes-home',
  true,
  /\.tsx$/,
);

export default function RouterHomeScreen() {
  return <RouterRoot context={context} />;
}
