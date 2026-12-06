import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The app the API reference shows on Stack's page, from ../routes-reference-stack:
// a note, Trip to Turin, opened in a stack, with the list of notes below it,
// so a back button at (23, 23), and its to-do list centered, 520 wide, from
// (140, 221) to (660, 385). Run with the Adwaita package.
const context: RouteContext = (require as any).context('../routes-reference-stack', true, /\.tsx$/);

export default function ReferenceStackScreen() {
  return <RouterRoot context={context} initialHref="/trip-to-turin" />;
}
