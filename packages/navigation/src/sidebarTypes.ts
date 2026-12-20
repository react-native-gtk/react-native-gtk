import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  TabActionHelpers,
  TabRouterOptions,
} from '@react-navigation/native';
import type {ReactNode} from 'react';

import type {AdwaitaSidebarNavigationState} from './AdwaitaSidebarRouter';

/** The sidebar navigator's events, besides React Navigation's `focus`, `blur` and `state`. */
export type AdwaitaSidebarNavigationEventMap = {
  /**
   * When the user picks the screen in the sidebar, before the navigator
   * shows it, which `preventDefault` stops.
   */
  sidebarItemPress: {data: undefined; canPreventDefault: true};
};

/**
 * The options of a sidebar navigator's screen, as `options` or the
 * navigator's `screenOptions` give them.
 *
 * @example
 * ```tsx
 * <Sidebar.Screen
 *   name="Archive"
 *   component={ArchiveScreen}
 *   options={{
 *     sidebarIcon: FolderIcon,
 *     sidebarStartsSection: true,
 *     sidebarSectionTitle: 'Folders',
 *   }}
 * />
 * ```
 */
export type AdwaitaSidebarNavigationOptions = {
  /** The screen's title, which its header bar shows. The route's name without it. */
  title?: string;
  /** The screen's row's label in the sidebar, the title without it. */
  sidebarLabel?: string;
  /** The icon theme's icon the row shows, by its name. */
  sidebarIconName?: string;
  /**
   * An icon of [`@react-native-gtk/icons`](/guides/icons/#in-tabs-and-sidebars)
   * the row shows, such as `sidebarIcon: FolderIcon`.
   */
  sidebarIcon?: {iconName: string; addToTheme: () => void};
  /** A number the row shows, such as unread messages. */
  sidebarBadge?: number;
  /**
   * Whether the screen has a row only while it's focused, for a screen only
   * navigating leads to.
   */
  sidebarHidden?: boolean;
  /** Whether the screen's row starts a section of the sidebar. */
  sidebarStartsSection?: boolean;
  /** The title of the section the row starts, if any. */
  sidebarSectionTitle?: string;
  /**
   * Whether the screen is shown below a header bar, in a toolbar view.
   *
   * @default true
   */
  headerShown?: boolean;
  /** What the screen's header bar shows in place of its title. */
  headerTitle?: () => ReactNode;
  /** What the screen's header bar shows at its start. */
  headerLeft?: () => ReactNode;
  /** What the screen's header bar shows at its end. */
  headerRight?: () => ReactNode;
  /**
   * The bars above the screen, below its header bar, in its toolbar view,
   * such as a search bar or a chat's pinned message. A fragment holds more
   * than one, top to bottom. With `headerShown: false`, they're the screen's
   * only top bars. Given in the navigator's `screenOptions`, every screen
   * shares them, and they stay as the user picks another screen.
   */
  topBar?: () => ReactNode;
  /**
   * How the screen's top bars, its header bar included, stand out from its
   * content: not at all (`'flat'`), with a shadow (`'raised'`), as for
   * content that scrolls under them, or with a border (`'raised-border'`).
   *
   * @default 'flat'
   */
  topBarStyle?: 'flat' | 'raised' | 'raised-border';
  /**
   * The bars below the screen, at the bottom of its toolbar view, such as a
   * media player's controls. Given in the navigator's `screenOptions`, every
   * screen shares them, and they stay as the user picks another screen.
   */
  bottomBar?: () => ReactNode;
  /**
   * How the screen's bottom bars stand out from its content, as
   * `topBarStyle`.
   *
   * @default 'flat'
   */
  bottomBarStyle?: 'flat' | 'raised' | 'raised-border';
  /**
   * Whether the screen's top bars, its header bar included, show. Changed,
   * with `navigation.setOptions`, they slide in or out, as a full screen image
   * or video hides them. Hidden, they leave their space to the content, which
   * stays where it is if it extends to the top edge.
   *
   * @default true
   */
  revealTopBars?: boolean;
  /**
   * Whether the screen's bottom bars show, as `revealTopBars`.
   *
   * @default true
   */
  revealBottomBars?: boolean;
  /**
   * Whether the screen's content goes on under its top bars, to the top edge,
   * with the bars over it, as a design of the app's own fills the screen. A
   * flat header bar is clear there, so the content shows through.
   *
   * @default false
   */
  extendContentToTopEdge?: boolean;
  /**
   * Whether the screen's content goes on under its bottom bars, to the bottom
   * edge, as `extendContentToTopEdge` does under the top bars.
   *
   * @default false
   */
  extendContentToBottomEdge?: boolean;
  /**
   * Whether the screen renders only once it's first focused.
   *
   * @default true
   */
  lazy?: boolean;
};

/**
 * A sidebar screen's `navigation`: React Navigation's, with the tabs'
 * actions, such as `jumpTo`.
 */
export type AdwaitaSidebarNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  AdwaitaSidebarNavigationState<ParamList>,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationEventMap
> &
  TabActionHelpers<ParamList>;

/** The props of a sidebar navigator's screen component, to type it. */
export type AdwaitaSidebarScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  /** What navigates from the screen. */
  navigation: AdwaitaSidebarNavigationProp<ParamList, RouteName, NavigatorID>;
  /** The screen's route, with its params. */
  route: RouteProp<ParamList, RouteName>;
};

export type AdwaitaSidebarNavigationHelpers = NavigationHelpers<
  ParamListBase,
  AdwaitaSidebarNavigationEventMap
>;

/**
 * What the navigator's `sidebarContent` renders with, to navigate to its
 * screens and show which is focused.
 */
export type AdwaitaSidebarContentProps = {
  /** The navigator's state: its routes, and which is focused. */
  state: AdwaitaSidebarNavigationState;
  /** What navigates to the navigator's screens. */
  navigation: AdwaitaSidebarNavigationHelpers;
  /** Each route's options, by its key. */
  descriptors: AdwaitaSidebarDescriptorMap;
  /**
   * Whether the window shows one page at a time, the sidebar or the screen,
   * as narrow windows do. A list's rows shouldn't be selectable then, as
   * libadwaita's sidebars aren't.
   */
  collapsed: boolean;
};

// What the navigator shows in its sidebar, and how wide it is.
export type AdwaitaSidebarViewProps = {
  /** The title of the sidebar's header bar. */
  sidebarTitle: string;
  /** What the sidebar's header bar shows at its start. */
  sidebarHeaderLeft?: () => ReactNode;
  /** What the sidebar's header bar shows at its end, such as the app's main menu. */
  sidebarHeaderRight?: () => ReactNode;
  /**
   * What the sidebar shows below its header bar, in place of a row for each
   * screen, such as a list of chats, which navigates to the screens itself.
   * On a narrow window, each navigation shows the screen. While `collapsed`,
   * keep a list's rows from being selected, as libadwaita's sidebars do, so
   * that moving through them with the keys doesn't open them.
   */
  sidebarContent?: (props: AdwaitaSidebarContentProps) => ReactNode;
  /** The sidebar's least width beside the screen, as `NavigationSplitView`'s. */
  minSidebarWidth?: number;
  /** The sidebar's greatest width beside the screen, as `NavigationSplitView`'s. */
  maxSidebarWidth?: number;
  /** The fraction of the window's width the sidebar takes, between its least and greatest. */
  sidebarWidthFraction?: number;
  /**
   * The window's width, in sp, below which the window shows the sidebar and
   * the screen one at a time, as libadwaita's documentation collapses a
   * split view.
   *
   * @default 400
   */
  collapsedWidth?: number;
};

/**
 * The sidebar navigator's props, as `Sidebar.Navigator` takes them: its own
 * sidebar's, and React Navigation's, such as `initialRouteName`,
 * `screenOptions` and `backBehavior`.
 */
export type AdwaitaSidebarNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  AdwaitaSidebarNavigationState,
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationEventMap,
  AdwaitaSidebarNavigationProp<ParamListBase>
> &
  TabRouterOptions &
  AdwaitaSidebarViewProps;

export type AdwaitaSidebarDescriptor = Descriptor<
  AdwaitaSidebarNavigationOptions,
  AdwaitaSidebarNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaSidebarDescriptorMap = Record<string, AdwaitaSidebarDescriptor>;
