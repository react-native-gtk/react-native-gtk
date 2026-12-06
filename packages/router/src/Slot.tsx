import {
  createNavigatorFactory,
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
import type {ReactNode} from 'react';

import {withLayoutContext} from './layout';

// A navigator with nothing of its own: it renders the screen in focus.
function SlotNavigator({
  children,
  initialRouteName,
}: {
  children?: ReactNode;
  initialRouteName?: string;
}) {
  const {state, descriptors, render} = useNavigationBuilder<
    StackNavigationState<ParamListBase>,
    StackRouterOptions,
    StackActionHelpers<ParamListBase>,
    {},
    {}
  >(StackRouter, {children, initialRouteName});
  return render(descriptors[state.routes[state.index].key].render());
}

const createSlotNavigator = createNavigatorFactory(SlotNavigator) as () => TypedNavigator<
  NavigatorTypeBagBase,
  StaticConfig<any>
>;

/**
 * Where a `_layout` shows its screen in focus, inside what it renders itself,
 * with no navigator's header or switcher. A directory without a `_layout`
 * has one.
 *
 * @example
 * ```tsx
 * // app/_layout.tsx
 * export default function RootLayout() {
 *   return (
 *     <AccountProvider>
 *       <Slot />
 *     </AccountProvider>
 *   );
 * }
 * ```
 */
export const Slot = withLayoutContext(createSlotNavigator());
