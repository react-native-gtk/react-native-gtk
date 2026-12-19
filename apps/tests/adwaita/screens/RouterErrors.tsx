import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// A page that throws, in ../routes-errors. Run with the widgets package.
const context: RouteContext = (require as any).context('../routes-errors', true, /\.tsx$/);

export default function RouterErrorsScreen() {
  return <RouterRoot context={context} />;
}
