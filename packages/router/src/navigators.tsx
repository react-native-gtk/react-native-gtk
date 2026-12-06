import {
  createAdwaitaSidebarNavigator,
  createAdwaitaStackNavigator,
  createAdwaitaTabNavigator,
} from '@react-native-gtk/adwaita-navigation';

import {withLayoutContext} from './layout';

// The Adwaita navigators, for _layout files.
export const Stack = withLayoutContext(createAdwaitaStackNavigator());

export const Tabs = withLayoutContext(createAdwaitaTabNavigator(), {tabBarHidden: true});

export const Sidebar = withLayoutContext(createAdwaitaSidebarNavigator(), {sidebarHidden: true});
