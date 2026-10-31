import {
  type AdwaitaSidebarNavigationOptions,
  type AdwaitaSidebarNavigatorProps,
  type AdwaitaStackNavigationOptions,
  type AdwaitaStackNavigatorProps,
  type AdwaitaTabNavigationOptions,
  type AdwaitaTabNavigatorProps,
  createAdwaitaSidebarNavigator,
  createAdwaitaStackNavigator,
  createAdwaitaTabNavigator,
} from '@react-native-gtk/adwaita-navigation';

import {withLayoutContext} from './layout';

// The Adwaita navigators, for _layout files.
export const Stack = withLayoutContext<
  AdwaitaStackNavigatorProps,
  AdwaitaStackNavigationOptions
>(createAdwaitaStackNavigator() as never);

export const Tabs = withLayoutContext<
  AdwaitaTabNavigatorProps,
  AdwaitaTabNavigationOptions
>(createAdwaitaTabNavigator() as never, {tabBarHidden: true});

export const Sidebar = withLayoutContext<
  AdwaitaSidebarNavigatorProps,
  AdwaitaSidebarNavigationOptions
>(createAdwaitaSidebarNavigator() as never, {sidebarHidden: true});
