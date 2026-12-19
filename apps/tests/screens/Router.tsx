import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// File-based routing: a stack whose first screen is tabs, each with a header
// bar 46 high, then the pages in ../routes/main, which RouterPage lays out.
const context: RouteContext = (require as any).context('../routes/main', true, /\.tsx$/);

export default function RouterScreen() {
  return <RouterRoot context={context} />;
}
