import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The app `npm create react-native-gtk` makes, from its template's routes,
// which the website's quick start shows. Run with the Adwaita package.
const context: RouteContext = (require as any).context(
  '../../../../packages/create-react-native-gtk/template/app',
  true,
  /\.tsx$/,
);

export default function RouterTemplateScreen() {
  return <RouterRoot context={context} />;
}
