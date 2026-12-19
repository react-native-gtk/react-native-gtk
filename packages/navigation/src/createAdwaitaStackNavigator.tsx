import {
  createNavigatorFactory,
  createScreenFactory,
  type NavigatorTypeBagBase,
  type ParamListBase,
  type StackActionHelpers,
  type StackNavigationState,
  StackRouter,
  type StackRouterOptions,
  type StaticConfig,
  type TypedNavigator,
  useNavigationBuilder,
} from '@react-navigation/native';

import AdwaitaStackView from './AdwaitaStackView';
import type {
  AdwaitaStackNavigationEventMap,
  AdwaitaStackNavigationOptions,
  AdwaitaStackNavigationProp,
  AdwaitaStackNavigatorProps,
} from './stackTypes';

// A stack navigator on libadwaita's navigation view, as native-stack's is on
// react-native-screens: React Navigation's stack router, whose routes are the
// view's pages.
function AdwaitaStackNavigator({
  id,
  initialRouteName,
  UNSTABLE_routeNamesChangeBehavior,
  children,
  layout,
  screenListeners,
  screenOptions,
  screenLayout,
  UNSTABLE_router,
}: AdwaitaStackNavigatorProps) {
  const {state, descriptors, navigation, render} = useNavigationBuilder<
    StackNavigationState<ParamListBase>,
    StackRouterOptions,
    StackActionHelpers<ParamListBase>,
    AdwaitaStackNavigationOptions,
    AdwaitaStackNavigationEventMap
  >(StackRouter, {
    id,
    initialRouteName,
    UNSTABLE_routeNamesChangeBehavior,
    children,
    layout,
    screenListeners,
    screenOptions,
    screenLayout,
    UNSTABLE_router,
  });

  return render(
    <AdwaitaStackView state={state} navigation={navigation} descriptors={descriptors} />,
  );
}

/**
 * The types of the stack navigator, for React Navigation's static
 * configuration and its typed `navigation`.
 */
export type AdwaitaStackTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  /** The params of each of its routes, by the route's name. */
  ParamList: ParamList;
  /** The navigator's `id`, if it has one. */
  NavigatorID: NavigatorID;
  /** The navigator's state. */
  State: StackNavigationState<ParamList>;
  /** Its screens' options. */
  ScreenOptions: AdwaitaStackNavigationOptions;
  /** Its events. */
  EventMap: AdwaitaStackNavigationEventMap;
  /** Each route's `navigation`, by the route's name. */
  NavigationList: {
    [RouteName in keyof ParamList]: AdwaitaStackNavigationProp<ParamList, RouteName, NavigatorID>;
  };
  /** The navigator's component. */
  Navigator: typeof AdwaitaStackNavigator;
};

/**
 * A stack navigator on libadwaita's navigation view, as `native-stack` is on
 * iOS's and Android's: React Navigation's stack router, whose routes are the
 * view's pages. Each screen is shown below a header bar, as GNOME's pages
 * are, and from the second screen, the header bar has a back button, whose
 * menu goes back several screens at once.
 *
 * `navigate`, `push`, `pop`, `goBack` and React Navigation's other stack
 * actions change the stack: a screen pushed slides in over the one shown, and
 * going back slides it out. The user goes back with the back button, a
 * swipe, Escape, Alt+Left or the mouse's back button. `usePreventRemove`
 * keeps the user from going back, and hides the back button, while it
 * prevents it.
 *
 * @param config A static configuration of its screens, as React Navigation's
 * `createStaticNavigation` takes, rather than its `Navigator` and `Screen`
 * components.
 * @param ParamList The params of each of its routes, by the route's name.
 * @param NavigatorID The navigator's `id`, if it has one.
 * @param TypeBag Its types, {@link AdwaitaStackTypeBag} unless given.
 * @param Config The type of its static configuration.
 * @returns Its `Navigator` and `Screen` components.
 * @example
 * ```tsx
 * type ParamList = {Notes: undefined; Note: {id: string}};
 *
 * const Stack = createAdwaitaStackNavigator<ParamList>();
 *
 * export default function App() {
 *   return (
 *     <NavigationContainer>
 *       <Stack.Navigator>
 *         <Stack.Screen name="Notes" component={NotesScreen} />
 *         <Stack.Screen name="Note" component={NoteScreen} />
 *       </Stack.Navigator>
 *     </NavigationContainer>
 *   );
 * }
 * ```
 */
export function createAdwaitaStackNavigator<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = AdwaitaStackTypeBag<ParamList, NavigatorID>,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config?: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(AdwaitaStackNavigator)(config);
}

/**
 * Makes a screen of a stack navigator's static configuration, with
 * its options and listeners typed as the navigator's.
 */
export const createAdwaitaStackScreen = createScreenFactory<AdwaitaStackTypeBag>();
