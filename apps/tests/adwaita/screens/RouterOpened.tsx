import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The music app the website's home page shows, from ../routes-home, with the URL
// scheme rngtk-test, which the screenshot tests launch it with a URL of.
// Run with the Adwaita package.
const context: RouteContext = (require as any).context('../routes-home', true, /\.tsx$/);

const SCHEMES = ['rngtk-test'];

export default function RouterOpenedScreen() {
  return <RouterRoot context={context} schemes={SCHEMES} />;
}
