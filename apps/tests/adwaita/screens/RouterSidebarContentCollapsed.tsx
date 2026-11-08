import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

import {CollapsedWidthContext} from '../components/CollapsedWidthContext';

// The sidebar of RouterSidebarContent, collapsed, in place of the screen,
// whatever the window's width. Run with the Adwaita package.
const context: RouteContext = (require as any).context('../routes-sidebar-content', true, /\.tsx$/);

export default function RouterSidebarContentCollapsedScreen() {
  return (
    <CollapsedWidthContext value={10000}>
      <RouterRoot context={context} />
    </CollapsedWidthContext>
  );
}
