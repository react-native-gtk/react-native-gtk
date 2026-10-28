import {
  HeaderBar,
  NavigationPage,
  NavigationView,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {
  type ParamListBase,
  StackActions,
  type StackNavigationState,
  usePreventRemoveContext,
} from '@react-navigation/native';

import type {
  AdwaitaStackDescriptorMap,
  AdwaitaStackNavigationHelpers,
} from './stackTypes';

type Props = {
  state: StackNavigationState<ParamListBase>;
  navigation: AdwaitaStackNavigationHelpers;
  descriptors: AdwaitaStackDescriptorMap;
};

// Shows the stack's routes as a navigation view's pages, as native-stack
// shows them as react-native-screens' screens. A page the user pops, which
// the navigation view has slid out already, pops its route, and those above
// it.
export default function AdwaitaStackView({
  state,
  navigation,
  descriptors,
}: Props) {
  const {preventedRoutes} = usePreventRemoveContext();
  return (
    <NavigationView>
      {state.routes.map((route, index) => {
        const {options, render} = descriptors[route.key];
        const canGoBack = index > 0;
        const content = render();
        return (
          <NavigationPage
            key={route.key}
            title={options.title ?? route.name}
            // libadwaita lets nothing stop a pop once the user makes it, so
            // usePreventRemove stops the user from making one.
            canPop={
              options.gestureEnabled !== false &&
              !preventedRoutes[route.key]?.preventRemove
            }
            onPopped={() => {
              const current = navigation.getState();
              if (current.routes.some(other => other.key === route.key)) {
                navigation.dispatch({
                  ...StackActions.pop(),
                  source: route.key,
                  target: current.key,
                });
              }
            }}>
            {options.headerShown === false ? (
              content
            ) : (
              <ToolbarView
                topBar={
                  <HeaderBar
                    start={options.headerLeft?.({canGoBack})}
                    end={options.headerRight?.({canGoBack})}
                  />
                }>
                {content}
              </ToolbarView>
            )}
          </NavigationPage>
        );
      })}
    </NavigationView>
  );
}
