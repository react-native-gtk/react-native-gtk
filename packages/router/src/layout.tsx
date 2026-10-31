import {useNavigation} from '@react-navigation/native';
import {
  Children,
  type ComponentType,
  createContext,
  isValidElement,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
} from 'react';

import {isNotFound, type RouteNode} from './routes';

// The route whose file is rendered: a layout's navigator takes its screens from
// it.
const RouteNodeContext = createContext<RouteNode | null>(null);

const components = new WeakMap<RouteNode, ComponentType>();

// A route's component, which stays the same so that its screen isn't remounted,
// but renders what its file exports at the time.
export function routeComponent(node: RouteNode): ComponentType {
  let component = components.get(node);
  if (component == null) {
    component = function Route() {
      const Page = node.load();
      return (
        <RouteNodeContext.Provider value={node}>
          <Page />
        </RouteNodeContext.Provider>
      );
    };
    components.set(node, component);
  }
  return component;
}

type ScreenProps<Options> = {
  // Which of the layout's screens this configures. In a page, without it, the
  // page configures its own.
  name?: string;
  options?: Options | ((props: any) => Options);
  [prop: string]: unknown;
};

// In a layout, configures a screen, and orders it among them. In a page,
// configures the page, as what it shows decides.
function Screen<Options>({name, options}: ScreenProps<Options>): null {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    if (name == null && options != null && typeof options !== 'function') {
      navigation.setOptions(options as object);
    }
  }, [name, navigation, options]);
  return null;
}

type NavigatorProps = {children?: ReactNode};

// Makes a layout's component of a navigator, whose screens are the directory's:
// those its children configure first, in their order, then the others. Pass
// React Navigation's navigator of your own to use it in a _layout.
export function withLayoutContext<
  Props extends NavigatorProps,
  Options extends object,
>(
  navigator: {
    Navigator: ComponentType<any>;
    Screen: ComponentType<any>;
  },
  // Options of screens that aren't meant to be listed, for tabs and sidebars.
  optionsOfInternalScreen?: Options,
) {
  const {Navigator, Screen: NavigatorScreen} = navigator;

  function Layout({children, ...props}: Omit<Props, 'children'> & NavigatorProps) {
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
    const screens = useMemo(() => {
      const configured = new Map<string, ScreenProps<Options>>();
      Children.forEach(children, child => {
        if (isValidElement<ScreenProps<Options>>(child)) {
          const {name} = child.props;
          if (routes.some(route => route.name === name)) {
            configured.set(name!, child.props);
          } else {
            console.warn(`The layout configures "${name}", which has no file.`);
          }
        }
      });
      return [
        ...[...configured.keys()].map(
          name => routes.find(route => route.name === name)!,
        ),
        ...routes.filter(route => !configured.has(route.name)),
      ].map(route => {
        const {options, ...screenProps} = configured.get(route.name) ?? {};
        return (
          <NavigatorScreen
            {...screenProps}
            key={route.name}
            name={route.name}
            component={routeComponent(route)}
            options={
              isNotFound(route.name) && options == null
                ? optionsOfInternalScreen
                : options
            }
          />
        );
      });
    }, [children, routes]);
    return (
      <Navigator {...(anchor != null ? {initialRouteName: anchor} : {})} {...props}>
        {screens}
      </Navigator>
    );
  }

  Layout.Screen = Screen as <Name extends string>(
    props: {name?: Name} & ScreenProps<Options>,
  ) => null;
  return Layout;
}
