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

const createSlotNavigator = createNavigatorFactory(
  SlotNavigator,
) as () => TypedNavigator<NavigatorTypeBagBase, StaticConfig<any>>;

// Where a layout shows its screen in focus, around what it renders itself.
export const Slot = withLayoutContext<
  {children?: ReactNode; initialRouteName?: string},
  {}
>(
  createSlotNavigator() as never,
);
