import {
  HeaderBar,
  ToolbarView,
  ViewStack,
  ViewStackPage,
  ViewSwitcher,
  ViewSwitcherBar,
} from '@react-native-gtk/adwaita';
import {
  CommonActions,
  type ParamListBase,
  type TabNavigationState,
} from '@react-navigation/native';
import {useState} from 'react';
import {useWindowDimensions} from 'react-native';

import type {
  AdwaitaTabDescriptorMap,
  AdwaitaTabNavigationHelpers,
} from './tabTypes';

type Props = {
  state: TabNavigationState<ParamListBase>;
  navigation: AdwaitaTabNavigationHelpers;
  descriptors: AdwaitaTabDescriptorMap;
};

// libadwaita's breakpoint for switchers, in sp: narrower windows show them
// below the screens.
const NARROW_WIDTH = 550;

// Shows the tabs' routes as a view stack's pages, below a header bar with a
// view switcher, or above a view switcher bar on narrow windows, as GNOME's
// apps do. A switch the user makes is a tab press, as on bottom-tabs' tab
// bar.
export default function AdwaitaTabView({
  state,
  navigation,
  descriptors,
}: Props) {
  const {width, fontScale} = useWindowDimensions();
  const narrow = width < NARROW_WIDTH * fontScale;
  const focusedRoute = state.routes[state.index];
  const {options} = descriptors[focusedRoute.key];
  const headerShown = options.headerShown !== false;
  // As bottom-tabs: the tabs focused once, which stay rendered.
  const [loaded, setLoaded] = useState([focusedRoute.key]);
  if (!loaded.includes(focusedRoute.key)) {
    setLoaded([...loaded, focusedRoute.key]);
  }
  // What the switchers name the view stack by.
  const stack = `tabs-${state.key}`;
  return (
    <ToolbarView
      topBar={
        headerShown && (
          <HeaderBar
            title={narrow ? (options.title ?? focusedRoute.name) : undefined}
            titleWidget={
              narrow ? undefined : <ViewSwitcher stack={stack} policy="wide" />
            }
            start={options.headerLeft?.()}
            end={options.headerRight?.()}
          />
        )
      }
      bottomBar={
        <ViewSwitcherBar stack={stack} reveal={narrow || !headerShown} />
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
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
            data: undefined,
          });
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
            tabBarLabel,
            tabBarIconName,
            tabBarBadge,
          } = descriptor.options;
          const rendered =
            !lazy ||
            loaded.includes(route.key) ||
            state.preloadedRouteKeys.includes(route.key);
          return (
            <ViewStackPage
              key={route.key}
              name={route.key}
              title={tabBarLabel ?? title ?? route.name}
              iconName={tabBarIconName}
              badgeNumber={tabBarBadge}>
              {rendered ? descriptor.render() : null}
            </ViewStackPage>
          );
        })}
      </ViewStack>
    </ToolbarView>
  );
}
