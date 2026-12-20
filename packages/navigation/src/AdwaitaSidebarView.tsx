import {
  HeaderBar,
  NavigationPage,
  NavigationSplitView,
  ToolbarView,
  ViewStack,
  ViewStackPage,
  ViewSwitcherSidebar,
} from '@react-native-gtk/widgets';
import {CommonActions} from '@react-navigation/native';
import {useRef} from 'react';
import {useWindowDimensions} from 'react-native';

import type {AdwaitaSidebarNavigationState} from './AdwaitaSidebarRouter';
import type {
  AdwaitaSidebarDescriptorMap,
  AdwaitaSidebarNavigationHelpers,
  AdwaitaSidebarViewProps,
} from './sidebarTypes';
import useRenderedRoutes from './useRenderedRoutes';

type Props = AdwaitaSidebarViewProps & {
  state: AdwaitaSidebarNavigationState;
  navigation: AdwaitaSidebarNavigationHelpers;
  descriptors: AdwaitaSidebarDescriptorMap;
};

// Shows the routes as a view stack's pages, in a split view's content,
// beside a view switcher sidebar, or the app's own sidebar content, or, on
// narrow windows, the sidebar, then the screen picked there, with a back
// button to the sidebar, as GNOME's apps do: navigating shows the screen,
// and the state says which shows. A pick the user makes in the view
// switcher sidebar is a sidebar item press.
export default function AdwaitaSidebarView({
  state,
  navigation,
  descriptors,
  sidebarTitle,
  sidebarHeaderLeft,
  sidebarHeaderRight,
  sidebarContent,
  minSidebarWidth,
  maxSidebarWidth,
  sidebarWidthFraction,
  collapsedWidth = 400,
}: Props) {
  const {width, fontScale} = useWindowDimensions();
  const collapsed = width < collapsedWidth * fontScale;
  const focusedRoute = state.routes[state.index];
  const {options} = descriptors[focusedRoute.key];
  const isRendered = useRenderedRoutes(state);
  // Whether the user's last pick was prevented, which then shows no screen.
  const pickPrevented = useRef(false);
  // What the sidebar and the switchers name the view stack by.
  const stack = `sidebar-${state.key}`;
  return (
    <NavigationSplitView
      collapsed={collapsed}
      minSidebarWidth={minSidebarWidth}
      maxSidebarWidth={maxSidebarWidth}
      sidebarWidthFraction={sidebarWidthFraction}
      showContent={state.contentShown}
      onShowContentChange={contentShown =>
        navigation.dispatch({
          type: contentShown ? 'SHOW_CONTENT' : 'SHOW_SIDEBAR',
          target: state.key,
        })
      }>
      <NavigationPage title={sidebarTitle}>
        <ToolbarView
          topBar={<HeaderBar start={sidebarHeaderLeft?.()} end={sidebarHeaderRight?.()} />}>
          {sidebarContent != null ? (
            sidebarContent({state, navigation, descriptors, collapsed})
          ) : (
            <ViewSwitcherSidebar
              stack={stack}
              mode={collapsed ? 'page' : 'sidebar'}
              onActivated={() => {
                // The focused screen, picked again, shows too.
                if (!pickPrevented.current) {
                  navigation.dispatch({type: 'SHOW_CONTENT', target: state.key});
                }
                pickPrevented.current = false;
              }}
            />
          )}
        </ToolbarView>
      </NavigationPage>
      <NavigationPage title={options.title ?? focusedRoute.name}>
        <ToolbarView
          topBar={
            <>
              {options.headerShown !== false && (
                <HeaderBar
                  titleWidget={options.headerTitle?.()}
                  start={options.headerLeft?.()}
                  end={options.headerRight?.()}
                />
              )}
              {options.topBar?.()}
            </>
          }
          topBarStyle={options.topBarStyle}
          bottomBar={options.bottomBar?.()}
          bottomBarStyle={options.bottomBarStyle}
          revealTopBars={options.revealTopBars}
          revealBottomBars={options.revealBottomBars}
          extendContentToTopEdge={options.extendContentToTopEdge}
          extendContentToBottomEdge={options.extendContentToBottomEdge}>
          <ViewStack
            nativeID={stack}
            visiblePage={focusedRoute.key}
            onVisiblePageChange={key => {
              const route = state.routes.find(other => other.key === key);
              if (route == null) {
                return;
              }
              const event = navigation.emit({
                type: 'sidebarItemPress',
                target: route.key,
                canPreventDefault: true,
                data: undefined,
              });
              pickPrevented.current = event.defaultPrevented;
              if (!event.defaultPrevented) {
                navigation.dispatch({
                  ...CommonActions.navigate(route.name, route.params),
                  target: state.key,
                });
              }
            }}>
            {state.routes.map(route => {
              const descriptor = descriptors[route.key];
              const {
                lazy = true,
                title,
                sidebarLabel,
                sidebarIconName,
                sidebarIcon,
                sidebarBadge,
                sidebarStartsSection,
                sidebarSectionTitle,
                sidebarHidden,
              } = descriptor.options;
              if (sidebarHidden && route.key !== focusedRoute.key) {
                return null;
              }
              return (
                <ViewStackPage
                  key={route.key}
                  name={route.key}
                  title={sidebarLabel ?? title ?? route.name}
                  icon={sidebarIcon}
                  iconName={sidebarIconName}
                  badgeNumber={sidebarBadge}
                  startsSection={sidebarStartsSection}
                  sectionTitle={sidebarSectionTitle}>
                  {isRendered(route.key, lazy) ? descriptor.render() : null}
                </ViewStackPage>
              );
            })}
          </ViewStack>
        </ToolbarView>
      </NavigationPage>
    </NavigationSplitView>
  );
}
