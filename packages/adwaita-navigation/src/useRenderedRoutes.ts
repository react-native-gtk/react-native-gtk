import type {
  ParamListBase,
  TabNavigationState,
} from '@react-navigation/native';
import {useState} from 'react';

// Which routes of a tab router's `state` render their screens, as
// bottom-tabs renders them: those focused once, which stay rendered, those
// preloaded, and those that are not lazy.
export default function useRenderedRoutes(
  state: TabNavigationState<ParamListBase>,
): (routeKey: string, lazy: boolean | undefined) => boolean {
  const focusedKey = state.routes[state.index].key;
  const [focused, setFocused] = useState([focusedKey]);
  if (!focused.includes(focusedKey)) {
    setFocused([...focused, focusedKey]);
  }
  return (routeKey, lazy = true) =>
    !lazy ||
    focused.includes(routeKey) ||
    state.preloadedRouteKeys.includes(routeKey);
}
