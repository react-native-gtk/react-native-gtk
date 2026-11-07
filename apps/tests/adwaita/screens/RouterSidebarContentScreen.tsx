import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

import {CollapsedWidthContext} from './CollapsedWidthContext';

// A sidebar of the app's own as the root layout, in ../routes-sidebar-content,
// beside the window or, collapsed, in place of the screen. Run with the
// Adwaita package.
const context: RouteContext = (require as any).context('../routes-sidebar-content', true, /\.tsx$/);

export default function RouterSidebarContentScreen() {
  return <RouterRoot context={context} />;
}

export function RouterSidebarContentCollapsedScreen() {
  return (
    <CollapsedWidthContext value={10000}>
      <RouterRoot context={context} />
    </CollapsedWidthContext>
  );
}
