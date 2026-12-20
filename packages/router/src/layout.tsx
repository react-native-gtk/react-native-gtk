import {useNavigation, useRoute, useTheme} from '@react-navigation/native';
import {
  Children,
  type ComponentProps,
  type ComponentType,
  createContext,
  isValidElement,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
} from 'react';

import {ErrorBoundaryContext, RouteErrorBoundary} from './ErrorBoundary';
import {isNotFound} from './routeFiles';
import type {RouteNode} from './routes';

// The route whose file is rendered: a layout's navigator takes its screens from
// it.
const RouteNodeContext = createContext<RouteNode | null>(null);

const components = new WeakMap<RouteNode, ComponentType>();

// A route's component, which stays the same so that its screen isn't remounted,
// but renders what its file exports at the time. What it throws shows its
// file's ErrorBoundary, or its nearest layout's, in its screen, whose header
// stays.
export function routeComponent(node: RouteNode): ComponentType {
  let component = components.get(node);
  if (component == null) {
    component = function Route() {
      const Page = node.load();
      const inherited = useContext(ErrorBoundaryContext);
      const fallback = node.errorBoundary() ?? inherited;
      return (
        <RouteNodeContext.Provider value={node}>
          <ErrorBoundaryContext.Provider value={fallback}>
            <RouteErrorBoundary fallback={fallback}>
              <Page />
            </RouteErrorBoundary>
          </ErrorBoundaryContext.Provider>
        </RouteNodeContext.Provider>
      );
    };
    components.set(node, component);
  }
  return component;
}

// What a layout takes of React Navigation's navigator: its component, and
// its screens'.
type LayoutNavigator = {
  Navigator: ComponentType<any>;
  Screen: (props: any) => null;
};

type NavigatorScreenProps<N extends LayoutNavigator> = Parameters<N['Screen']>[0];

// A screen's options as an object, rather than what gives them.
type OptionsOf<N extends LayoutNavigator> = Exclude<
  NavigatorScreenProps<N>['options'],
  Function | undefined
>;

// A layout's Screen: the navigator's own, but its file shows it, and a page
// configures itself without a name.
type LayoutScreenProps<N extends LayoutNavigator> = Omit<
  NavigatorScreenProps<N>,
  'name' | 'component' | 'getComponent' | 'children'
> & {
  /**
   * The screen's file, as its layout names it, such as `index` or
   * `notes/[id]`. A page configuring itself leaves it out.
   */
  name?: string;
};

// The navigator's props, but what the router gives it: the directory's
// screens, and the one it starts at, the layout's anchor.
type LayoutProps<N extends LayoutNavigator> = Omit<
  ComponentProps<N['Navigator']>,
  'children' | 'initialRouteName'
> & {
  /**
   * Its `Screen`s, which configure the directory's screens and order them:
   * those first, in their order, then the others, the index first.
   */
  children?: ReactNode;
};

type Options = object | ((props: {route: unknown; navigation: unknown; theme: unknown}) => object);

// In a layout, configures a screen, and orders it among them. In a page,
// configures the page, as what it shows decides: with options, or what gives
// them from its route, navigation and theme, as a layout's may.
function Screen({name, options}: {name?: string; options?: Options}): null {
  const navigation = useNavigation();
  const route = useRoute();
  const theme = useTheme();
  useLayoutEffect(() => {
    if (name == null && options != null) {
      navigation.setOptions(
        typeof options === 'function' ? options({route, navigation, theme}) : options,
      );
    }
  }, [name, navigation, options, route, theme]);
  return null;
}

/**
 * Makes a layout's navigator of a React Navigation navigator, as `Stack`,
 * `Tabs` and `Sidebar` are, so that a `_layout` can use a navigator of its
 * own: its screens are the directory's files, and it has a `Screen` that
 * configures them.
 *
 * @param navigator The navigator, as React Navigation's `create…Navigator()`
 * makes it.
 * @param optionsOfInternalScreen The options of the router's own screens,
 * such as `+not-found`, which a tab bar or a sidebar shouldn't list.
 * @example
 * ```tsx
 * export const Drawer = withLayoutContext(createDrawerNavigator());
 * ```
 */
export function withLayoutContext<N extends LayoutNavigator>(
  navigator: N,
  optionsOfInternalScreen?: OptionsOf<N>,
) {
  const {Navigator, Screen: NavigatorScreen} = navigator;

  function Layout({children, ...props}: LayoutProps<N>) {
    const node = useContext(RouteNodeContext);
    if (node?.children == null) {
      throw new Error('A navigator of the router must be in a _layout file.');
    }
    const routes = node.children;
    const anchor = node.anchor();
    if (anchor != null && !routes.some(route => route.name === anchor)) {
      throw new Error(
        `The layout's anchor is "${anchor}", which has no file. Its screens: ` +
          routes.map(route => route.name).join(', '),
      );
    }
    // Each configured screen's props, which go to the navigator's Screen, and
    // the names configured that no file has.
    const configured = new Map<string, {name?: string; options?: unknown}>();
    const unknown: string[] = [];
    Children.forEach(children, child => {
      if (isValidElement<{name?: string; options?: unknown}>(child)) {
        const {name} = child.props;
        if (name != null && routes.some(route => route.name === name)) {
          configured.set(name, child.props);
        } else {
          unknown.push(`"${name}"`);
        }
      }
    });
    // Once each time it changes, rather than on each render.
    const error =
      __DEV__ && unknown.length > 0
        ? `The layout configures ${unknown.join(', ')}, which ` +
          `${unknown.length === 1 ? 'has' : 'have'} no file. Its screens: ` +
          routes.map(route => route.name).join(', ')
        : null;
    useEffect(() => {
      if (error != null) {
        console.error(error);
      }
    }, [error]);
    const screens = [
      ...[...configured.keys()].map(name => routes.find(route => route.name === name)!),
      ...routes.filter(route => !configured.has(route.name)),
    ].map(route => {
      const {options, ...screenProps} = configured.get(route.name) ?? {};
      return (
        <NavigatorScreen
          {...screenProps}
          key={route.name}
          name={route.name}
          component={routeComponent(route)}
          options={isNotFound(route.name) && options == null ? optionsOfInternalScreen : options}
        />
      );
    });
    return (
      <Navigator {...props} {...(anchor != null ? {initialRouteName: anchor} : {})}>
        {screens}
      </Navigator>
    );
  }

  /**
   * Configures a screen: in a layout, the file it names, which it also
   * orders among the others. In a page, without a name, the page itself, as
   * what it shows decides. Its `options` are an object, or a function of the
   * page's `route`, `navigation` and `theme` that gives them.
   *
   * @example
   * ```tsx
   * export default function Note() {
   *   const {id} = useLocalSearchParams<'/notes/[id]'>();
   *   return (
   *     <>
   *       <Stack.Screen options={{title: `Note ${id}`}} />
   *       <NoteContent id={id} />
   *     </>
   *   );
   * }
   * ```
   */
  Layout.Screen = Screen as (props: LayoutScreenProps<N>) => null;
  return Layout;
}
