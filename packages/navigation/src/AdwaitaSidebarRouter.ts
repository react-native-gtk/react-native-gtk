import {
  type CommonNavigationAction,
  type ParamListBase,
  type Router,
  type TabActionType,
  type TabNavigationState,
  TabRouter,
  type TabRouterOptions,
} from '@react-navigation/native';

/**
 * The sidebar navigator's state: React Navigation's tab state, and which of
 * the sidebar and the screen a narrow window shows.
 */
export type AdwaitaSidebarNavigationState<ParamList extends ParamListBase = ParamListBase> =
  TabNavigationState<ParamList> & {
    /**
     * Whether a narrow window shows the focused screen rather than the
     * sidebar, as it shows one at a time.
     */
    contentShown: boolean;
  };

export type AdwaitaSidebarActionType =
  | TabActionType
  | {
      // The navigator's own: the user picked the focused screen in the view
      // switcher sidebar, or went back from the screen to the sidebar.
      type: 'SHOW_CONTENT' | 'SHOW_SIDEBAR';
      source?: string;
      target?: string;
    };

function withContentShown(
  state: AdwaitaSidebarNavigationState,
  contentShown: boolean,
): AdwaitaSidebarNavigationState {
  return state.contentShown === contentShown ? state : {...state, contentShown};
}

// React Navigation's tab router, whose state also says whether the split
// view shows the screen or the sidebar while collapsed, as drawer's says
// whether its drawer is open: navigating shows the screen, each time, even
// to the screen in focus with the same params, as when the user picks it
// again after going back to the sidebar.
export function AdwaitaSidebarRouter(
  options: TabRouterOptions,
): Router<AdwaitaSidebarNavigationState, AdwaitaSidebarActionType | CommonNavigationAction> {
  const router = TabRouter(options) as unknown as Router<
    AdwaitaSidebarNavigationState,
    AdwaitaSidebarActionType | CommonNavigationAction
  >;
  return {
    ...router,

    getInitialState(routerOptions) {
      return {...router.getInitialState(routerOptions), contentShown: false};
    },

    getRehydratedState(partialState, routerOptions) {
      if (partialState.stale === false) {
        return partialState as AdwaitaSidebarNavigationState;
      }
      return {
        ...router.getRehydratedState(partialState, routerOptions),
        contentShown: partialState.contentShown ?? false,
      };
    },

    getStateForAction(state, action, routerOptions) {
      switch (action.type) {
        case 'SHOW_CONTENT':
          return withContentShown(state, true);
        case 'SHOW_SIDEBAR':
          return withContentShown(state, false);
        case 'JUMP_TO':
        case 'NAVIGATE':
        case 'NAVIGATE_DEPRECATED': {
          const result = router.getStateForAction(state, action, routerOptions);
          return result != null && result.stale === false
            ? withContentShown(result as AdwaitaSidebarNavigationState, true)
            : result;
        }
        default:
          return router.getStateForAction(state, action, routerOptions);
      }
    },
  };
}
