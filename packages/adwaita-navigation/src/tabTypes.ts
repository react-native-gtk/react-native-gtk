import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  TabActionHelpers,
  TabNavigationState,
  TabRouterOptions,
} from '@react-navigation/native';
import type {ReactNode} from 'react';

/**
 * The tab navigator's events, besides React Navigation's `focus`, `blur` and
 * `state`.
 *
 * @example
 * ```tsx
 * <Tab.Screen
 *   name="Compose"
 *   component={ComposeScreen}
 *   listeners={{tabPress: event => draftsLocked && event.preventDefault()}}
 * />
 * ```
 */
export type AdwaitaTabNavigationEventMap = {
  /**
   * When the user switches to the screen's tab, before the navigator does,
   * which `preventDefault` stops.
   */
  tabPress: {data: undefined; canPreventDefault: true};
};

/**
 * The options of a tab navigator's screen, as `options` or the navigator's
 * `screenOptions` give them.
 *
 * @example
 * ```tsx
 * <Tab.Screen
 *   name="Inbox"
 *   component={InboxScreen}
 *   options={{tabBarIcon: MailUnreadIcon, tabBarBadge: unread}}
 * />
 * ```
 */
export type AdwaitaTabNavigationOptions = {
  /**
   * The screen's title, which the header bar shows while the window is too
   * narrow for the tabs there. The route's name without it.
   */
  title?: string;
  /** The tab's label, the title without it. */
  tabBarLabel?: string;
  /** The icon theme's icon the tab shows, by its name. */
  tabBarIconName?: string;
  /**
   * An icon of [`@react-native-gtk/icons`](/guides/icons/#in-tabs-and-sidebars)
   * the tab shows, such as `tabBarIcon: MailUnreadIcon`.
   */
  tabBarIcon?: {iconName: string; addToTheme: () => void};
  /** A number the tab shows, such as unread messages. */
  tabBarBadge?: number;
  /**
   * Whether the screen has a tab only while it's focused, for a screen only
   * navigating leads to.
   */
  tabBarHidden?: boolean;
  /**
   * Whether the screens are shown below a header bar, in a toolbar view,
   * with the tabs in it on wide windows, as the focused screen says. Without
   * one, the tabs are below the screens.
   *
   * @default true
   */
  headerShown?: boolean;
  /** What the header bar shows at its start while the screen is focused. */
  headerLeft?: () => ReactNode;
  /** What the header bar shows at its end while the screen is focused. */
  headerRight?: () => ReactNode;
  /**
   * Whether the screen renders only once it's first focused.
   *
   * @default true
   */
  lazy?: boolean;
};

/**
 * A tab screen's `navigation`: React Navigation's, with the tabs' actions,
 * such as `jumpTo`.
 */
export type AdwaitaTabNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  TabNavigationState<ParamList>,
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationEventMap
> &
  TabActionHelpers<ParamList>;

/** The props of a tab navigator's screen component, to type it. */
export type AdwaitaTabScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  /** What navigates from the screen. */
  navigation: AdwaitaTabNavigationProp<ParamList, RouteName, NavigatorID>;
  /** The screen's route, with its params. */
  route: RouteProp<ParamList, RouteName>;
};

export type AdwaitaTabNavigationHelpers = NavigationHelpers<
  ParamListBase,
  AdwaitaTabNavigationEventMap
>;

/**
 * The tab navigator's props, as `Tab.Navigator` takes them: React
 * Navigation's own, such as `initialRouteName`, `screenOptions` and
 * `backBehavior`.
 */
export type AdwaitaTabNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  TabNavigationState<ParamListBase>,
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationEventMap,
  AdwaitaTabNavigationProp<ParamListBase>
> &
  TabRouterOptions;

export type AdwaitaTabDescriptor = Descriptor<
  AdwaitaTabNavigationOptions,
  AdwaitaTabNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaTabDescriptorMap = Record<string, AdwaitaTabDescriptor>;
