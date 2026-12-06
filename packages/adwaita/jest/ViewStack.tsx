import {
  Children,
  createContext,
  createElement,
  isValidElement,
  type ReactNode,
  use,
  useLayoutEffect,
  useSyncExternalStore,
} from 'react';
import {type NativeSyntheticEvent, StyleSheet, Text} from 'react-native';

import type {NativeProps as ViewStackProps} from '../src/ViewStackNativeComponent';
import type {ViewStackPageProps as PageProps} from '../src/ViewStackPage';
import type {NativeProps as NativePageProps} from '../src/ViewStackPageNativeComponent';
import type {NativeProps as SwitcherBarProps} from '../src/ViewSwitcherBarNativeComponent';
import type {NativeProps as SwitcherProps} from '../src/ViewSwitcherNativeComponent';
import type {NativeProps as SidebarProps} from '../src/ViewSwitcherSidebarNativeComponent';

// What switchers know of a view stack, by its nativeID: its pages, as the app
// renders them, the one it shows, and how a switcher shows another.
type Stack = {pages: PageProps[]; visible: string | undefined; show: (name: string) => void};

const stacks = new Map<string, Stack>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(id: string, stack: Stack | undefined) {
  if (stack == null) {
    stacks.delete(id);
  } else {
    stacks.set(id, stack);
  }
  listeners.forEach(listener => listener());
}

function useStack(id: string) {
  return useSyncExternalStore(subscribe, () => stacks.get(id));
}

const VisibleContext = createContext<string | undefined>(undefined);

// An AdwViewStack: it shows the page its visiblePage names, or its first,
// which its switchers switch, by its nativeID.
export function AdwViewStack({
  visiblePage,
  onVisiblePageChange,
  children,
  ...props
}: ViewStackProps & {children?: ReactNode}) {
  const pages = Children.toArray(children)
    .filter(isValidElement<PageProps>)
    .map(page => page.props);
  const visible =
    visiblePage != null && pages.some(page => page.name === visiblePage)
      ? visiblePage
      : pages[0]?.name;
  const id = props.nativeID;
  useLayoutEffect(() => {
    if (id == null) {
      return;
    }
    publish(id, {
      pages,
      visible,
      show: name => {
        if (name !== visible) {
          onVisiblePageChange?.({nativeEvent: {name}} as NativeSyntheticEvent<{name: string}>);
        }
      },
    });
    return () => publish(id, undefined);
  });
  return createElement(
    'AdwViewStack',
    {...props, visiblePage},
    <VisibleContext value={visible}>{children}</VisibleContext>,
  );
}

// An AdwViewStackPage: a tab panel, named by its title, which shows while it's
// its stack's visible page.
export function AdwViewStackPage({name, title, style, children, ...props}: NativePageProps) {
  const shown = use(VisibleContext) === name;
  return createElement(
    'AdwViewStackPage',
    {
      ...props,
      name,
      title,
      accessible: true,
      role: 'tabpanel',
      accessibilityLabel: props.accessibilityLabel ?? (title || undefined),
      style: shown ? style : [style, styles.hidden],
    },
    children,
  );
}

// The pages as a switcher's tabs: each named by its title, with its badge, and
// selected while it shows. A press shows it.
function tabs(stack: Stack | undefined) {
  return stack?.pages.map(page =>
    createElement(
      'AdwViewSwitcherButton',
      {
        key: page.name,
        accessible: true,
        role: 'tab',
        accessibilityLabel: page.title || undefined,
        accessibilityState: {selected: page.name === stack.visible},
        onPress: () => stack.show(page.name),
      },
      page.title ? <Text>{page.title}</Text> : null,
      page.badgeNumber ? <Text>{String(page.badgeNumber)}</Text> : null,
    ),
  );
}

// An AdwViewSwitcher: a tab list of its stack's pages.
export function AdwViewSwitcher({stack, ...props}: SwitcherProps) {
  return createElement(
    'AdwViewSwitcher',
    {...props, stack, accessible: true, role: 'tablist'},
    tabs(useStack(stack)),
  );
}

// An AdwViewSwitcherBar: a tab list of its stack's pages, while it's revealed.
export function AdwViewSwitcherBar({stack, reveal = false, ...props}: SwitcherBarProps) {
  const shown = useStack(stack);
  return createElement(
    'AdwViewSwitcherBar',
    reveal
      ? {...props, stack, reveal, accessible: true, role: 'tablist'}
      : {...props, stack, reveal},
    reveal ? tabs(shown) : null,
  );
}

// An AdwViewSwitcherSidebar: what it shows above its stack's pages, a list of
// them, each an item named by its title, with its badge, selected while it
// shows, after its section's title, and what it shows below them. A press
// shows its page, then activates it.
export function AdwViewSwitcherSidebar({stack, onActivated, children, ...props}: SidebarProps) {
  const shown = useStack(stack);
  const slots = Children.toArray(children).filter(isValidElement<{name?: string}>);
  return createElement(
    'AdwViewSwitcherSidebar',
    {...props, stack},
    slots.filter(slot => slot.props.name === 'prefix'),
    createElement(
      'AdwViewSwitcherSidebarList',
      {accessible: true, role: 'list'},
      shown?.pages.map(page => [
        page.sectionTitle ? <Text key={`${page.name}-section`}>{page.sectionTitle}</Text> : null,
        createElement(
          'AdwViewSwitcherSidebarRow',
          {
            key: page.name,
            accessible: true,
            role: 'listitem',
            accessibilityLabel: page.title || undefined,
            accessibilityState: {selected: page.name === shown.visible},
            onPress: () => {
              shown.show(page.name);
              onActivated?.({nativeEvent: null} as NativeSyntheticEvent<null>);
            },
          },
          page.title ? <Text>{page.title}</Text> : null,
          page.badgeNumber ? <Text>{String(page.badgeNumber)}</Text> : null,
        ),
      ]),
    ),
    slots.filter(slot => slot.props.name === 'suffix'),
  );
}

const styles = StyleSheet.create({
  hidden: {display: 'none'},
});
