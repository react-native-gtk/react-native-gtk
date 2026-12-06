import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  StackActionHelpers,
  StackNavigationState,
  StackRouterOptions,
} from '@react-navigation/native';
import type {ReactNode} from 'react';

/**
 * The stack navigator's events: none of its own, but React Navigation's
 * `focus`, `blur`, `beforeRemove` and `state`.
 */
export type AdwaitaStackNavigationEventMap = {};

/**
 * The options of a stack navigator's screen, as `options` or the navigator's
 * `screenOptions` give them.
 *
 * @example
 * ```tsx
 * <Stack.Screen
 *   name="Note"
 *   component={NoteScreen}
 *   options={({route}) => ({
 *     title: noteTitle(route.params.id),
 *     headerRight: () => <Button icon={StarIcon} appearance="flat" />,
 *   })}
 * />
 * ```
 */
export type AdwaitaStackNavigationOptions = {
  /**
   * The page's title, which its header bar shows, and the back button's menu
   * names it by. The route's name without it.
   */
  title?: string;
  /**
   * Whether the screen is shown below a header bar, in a toolbar view, as
   * GNOME's pages are. Without one, the screen shows its own, in a
   * `ToolbarView` of its own.
   *
   * @default true
   */
  headerShown?: boolean;
  /** What the header bar shows at its start, after the back button. */
  headerLeft?: (props: AdwaitaStackHeaderItemProps) => ReactNode;
  /** What the header bar shows at its end. */
  headerRight?: (props: AdwaitaStackHeaderItemProps) => ReactNode;
  /**
   * Whether the user can go back from the screen: with the header bar's back
   * button, a swipe, Escape, Alt+Left or the mouse's back button. It can't
   * while `usePreventRemove` prevents it.
   *
   * @default true
   */
  gestureEnabled?: boolean;
};

/** What a stack screen's `headerLeft` and `headerRight` render with. */
export type AdwaitaStackHeaderItemProps = {
  /** Whether there's a screen to go back to. */
  canGoBack: boolean;
};

/**
 * A stack screen's `navigation`: React Navigation's, with the stack's
 * actions, such as `push` and `pop`.
 */
export type AdwaitaStackNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  StackNavigationState<ParamList>,
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationEventMap
> &
  StackActionHelpers<ParamList>;

/**
 * The props of a stack navigator's screen component, to type it.
 *
 * @example
 * ```tsx
 * function NoteScreen({route}: AdwaitaStackScreenProps<ParamList, 'Note'>) {
 *   return <Note id={route.params.id} />;
 * }
 * ```
 */
export type AdwaitaStackScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  /** What navigates from the screen. */
  navigation: AdwaitaStackNavigationProp<ParamList, RouteName, NavigatorID>;
  /** The screen's route, with its params. */
  route: RouteProp<ParamList, RouteName>;
};

export type AdwaitaStackNavigationHelpers = NavigationHelpers<
  ParamListBase,
  AdwaitaStackNavigationEventMap
>;

/**
 * The stack navigator's props, as `Stack.Navigator` takes them: React
 * Navigation's own, such as `initialRouteName` and `screenOptions`.
 */
export type AdwaitaStackNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  StackNavigationState<ParamListBase>,
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationEventMap,
  AdwaitaStackNavigationProp<ParamListBase>
> &
  StackRouterOptions;

export type AdwaitaStackDescriptor = Descriptor<
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationProp<ParamListBase>,
  RouteProp<ParamListBase>
>;

export type AdwaitaStackDescriptorMap = Record<string, AdwaitaStackDescriptor>;
