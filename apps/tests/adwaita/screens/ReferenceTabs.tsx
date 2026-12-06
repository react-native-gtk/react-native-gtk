import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The app the API reference shows on Tabs's page, from ../routes-reference-tabs:
// recipes in tabs, with Recipes, Shopping and Favorites in the header bar,
// and four recipe cards, 284 by 173, centered from (108, 100) to (692, 462). Run with the Adwaita package.
const context: RouteContext = (require as any).context('../routes-reference-tabs', true, /\.tsx$/);

export default function ReferenceTabsScreen() {
  return <RouterRoot context={context} />;
}
