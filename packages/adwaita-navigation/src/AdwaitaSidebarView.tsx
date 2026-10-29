import {
  HeaderBar,
  NavigationPage,
  NavigationSplitView,
  ToolbarView,
  ViewStack,
  ViewStackPage,
  ViewSwitcherSidebar,
} from '@react-native-gtk/adwaita';
import {
  CommonActions,
  type ParamListBase,
  type TabNavigationState,
} from '@react-navigation/native';
import {useEffect, useRef, useState} from 'react';
import {useWindowDimensions} from 'react-native';

import type {
  AdwaitaSidebarDescriptorMap,
  AdwaitaSidebarHeaderProps,
  AdwaitaSidebarNavigationHelpers,
} from './sidebarTypes';

type Props = AdwaitaSidebarHeaderProps & {
  state: TabNavigationState<ParamListBase>;
  navigation: AdwaitaSidebarNavigationHelpers;
  descriptors: AdwaitaSidebarDescriptorMap;
};

// The width, in sp, below which the split view shows the sidebar or the
// screen, as libadwaita's documentation collapses it.
const COLLAPSED_WIDTH = 400;

// Shows the routes as a view stack's pages, in a split view's content,
// beside a view switcher sidebar, or, on narrow windows, the sidebar, then
// the screen picked there, with a back button to the sidebar, as GNOME's
// apps do. A pick the user makes is a sidebar item press.
export default function AdwaitaSidebarView({
  state,
  navigation,
  descriptors,
  sidebarTitle,
  sidebarHeaderLeft,
  sidebarHeaderRight,
}: Props) {
  const {width, fontScale} = useWindowDimensions();
  const collapsed = width < COLLAPSED_WIDTH * fontScale;
  const focusedRoute = state.routes[state.index];
  const {options} = descriptors[focusedRoute.key];
  // As bottom-tabs: the screens focused once, which stay rendered.
  const [loaded, setLoaded] = useState([focusedRoute.key]);
  if (!loaded.includes(focusedRoute.key)) {
    setLoaded([...loaded, focusedRoute.key]);
  }
  // Collapsed, the sidebar shows first, and the screen once the user picks
  // one, or the app navigates to another.
  const [showContent, setShowContent] = useState(false);
  const shownRoute = useRef(focusedRoute.key);
  useEffect(() => {
    if (shownRoute.current !== focusedRoute.key) {
      shownRoute.current = focusedRoute.key;
      setShowContent(true);
    }
  }, [focusedRoute.key]);
  // Whether the user's last pick was prevented, which then shows no screen.
  const pickPrevented = useRef(false);
  // What the sidebar and the switchers name the view stack by.
  const stack = `sidebar-${state.key}`;
  return (
    <NavigationSplitView
      collapsed={collapsed}
      showContent={showContent}
      onShowContentChange={setShowContent}>
      <NavigationPage title={sidebarTitle ?? ''}>
        <ToolbarView
          topBar={
            <HeaderBar
              start={sidebarHeaderLeft?.()}
              end={sidebarHeaderRight?.()}
            />
          }>
          <ViewSwitcherSidebar
            stack={stack}
            mode={collapsed ? 'page' : 'sidebar'}
            onActivated={() => {
              if (!pickPrevented.current) {
                setShowContent(true);
              }
              pickPrevented.current = false;
            }}
          />
        </ToolbarView>
      </NavigationPage>
      <NavigationPage title={options.title ?? focusedRoute.name}>
        <ToolbarView
          topBar={
            options.headerShown !== false && (
              <HeaderBar
                start={options.headerLeft?.()}
                end={options.headerRight?.()}
              />
            )
          }>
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
                sidebarBadge,
                sidebarStartsSection,
                sidebarSectionTitle,
              } = descriptor.options;
              const rendered =
                !lazy ||
                loaded.includes(route.key) ||
                state.preloadedRouteKeys.includes(route.key);
              return (
                <ViewStackPage
                  key={route.key}
                  name={route.key}
                  title={sidebarLabel ?? title ?? route.name}
                  iconName={sidebarIconName}
                  badgeNumber={sidebarBadge}
                  startsSection={sidebarStartsSection}
                  sectionTitle={sidebarSectionTitle}>
                  {rendered ? descriptor.render() : null}
                </ViewStackPage>
              );
            })}
          </ViewStack>
        </ToolbarView>
      </NavigationPage>
    </NavigationSplitView>
  );
}
