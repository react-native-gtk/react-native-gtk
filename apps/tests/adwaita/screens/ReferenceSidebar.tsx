import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The app the API reference shows on Sidebar's page, from ../routes-reference-sidebar:
// albums beside a sidebar of Albums, Artists and Playlists, 200 wide,
// with six covers, 168 square, from (224, 70) to (776, 475). Run with the Adwaita package.
const context: RouteContext = (require as any).context(
  '../routes-reference-sidebar',
  true,
  /\.tsx$/,
);

export default function ReferenceSidebarScreen() {
  return <RouterRoot context={context} />;
}
