// File-based routing, with Expo Router's conventions, on the navigation package's
// navigators.
export {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';

export {
  useGlobalSearchParams,
  useLocalSearchParams,
  usePathname,
  useRouter,
  useSegments,
} from './hooks';
export type {Params} from './href';
export type {Href, Register} from './typedRoutes';
export {withLayoutContext} from './layout';
export {Link, Redirect} from './Link';
export {Sidebar, Stack, Tabs} from './navigators';
export {type Router, router, type WindowOptions} from './router';
export {RouterRoot} from './RouterRoot';
export type {ErrorBoundaryProps, RouteContext} from './routes';
export {Slot} from './Slot';
