import {
  Children,
  createContext,
  createElement,
  isValidElement,
  type Key,
  type ReactNode,
  use,
  useState,
} from 'react';
import {type NativeSyntheticEvent, StyleSheet, Text} from 'react-native';

import type {NativeProps as HeaderBarProps} from '../src/HeaderBarNativeComponent';
import type {NativeProps as NavigationPageProps} from '../src/NavigationPageNativeComponent';
import type {NativeProps as SplitViewProps} from '../src/NavigationSplitViewNativeComponent';
import type {NativeProps as NavigationViewProps} from '../src/NavigationViewNativeComponent';
import {DialogContext} from './Dialog';

// What a page's container says of it, by its key there: whether it shows,
// and how a person goes back from it, if they can.
type Container = (
  key: Key,
  page: NavigationPageProps,
) => {shown: boolean; goBack: (() => void) | null};

const ContainerContext = createContext<Container | null>(null);
const KeyContext = createContext<Key>('');

// What a page tells the header bars on it: its title, and how its back
// button goes back, if it has one.
export const PageContext = createContext<{title: string; goBack: (() => void) | null} | null>(null);

// The pages, each with its key, which its container knows it by.
function pagesOf(children: ReactNode) {
  return Children.toArray(children).map((child, index) => {
    const key = isValidElement(child) && child.key != null ? child.key : index;
    return {
      key,
      element: (
        <KeyContext key={key} value={key}>
          {child}
        </KeyContext>
      ),
    };
  });
}

const popped = {nativeEvent: null} as NativeSyntheticEvent<null>;

// An AdwNavigationView: it shows its last page, which its header bar's back
// button pops, unless it can't be popped, or it's the first. A popped page
// stays out of the stack until the app stops rendering it.
export function AdwNavigationView({children, ...props}: NavigationViewProps) {
  const pages = pagesOf(children);
  const [poppedKeys, setPoppedKeys] = useState<readonly Key[]>([]);
  const stack = pages.filter(page => !poppedKeys.includes(page.key));
  const top = stack.at(-1)?.key;
  const container: Container = (key, page) => {
    const shown = key === top;
    return {
      shown,
      goBack:
        shown && stack.length > 1 && page.canPop !== false
          ? () => {
              setPoppedKeys([...poppedKeys.filter(other => pages.some(p => p.key === other)), key]);
              page.onPopped?.(popped);
            }
          : null,
    };
  };
  return createElement(
    'AdwNavigationView',
    props,
    <ContainerContext value={container}>{pages.map(page => page.element)}</ContainerContext>,
  );
}

// An AdwNavigationSplitView: its sidebar and its content side by side, or, while
// collapsed, the one showContent says, with a back button on the content's
// header bar to the sidebar.
export function AdwNavigationSplitView({
  collapsed = false,
  showContent = false,
  onShowContentChange,
  children,
  ...props
}: SplitViewProps) {
  const pages = pagesOf(children);
  const container: Container = key => {
    const content = key === pages[1]?.key;
    return {
      shown: !collapsed || content === showContent,
      goBack:
        collapsed && showContent && content
          ? () =>
              onShowContentChange?.({nativeEvent: {showContent: false}} as NativeSyntheticEvent<{
                showContent: boolean;
              }>)
          : null,
    };
  };
  return createElement(
    'AdwNavigationSplitView',
    props,
    <ContainerContext value={container}>{pages.map(page => page.element)}</ContainerContext>,
  );
}

// An AdwNavigationPage, which shows as its container says.
export function AdwNavigationPage({title, children, style, ...props}: NavigationPageProps) {
  const container = use(ContainerContext);
  const key = use(KeyContext);
  const {shown, goBack} = container?.(key, props) ?? {shown: true, goBack: null};
  return createElement(
    'AdwNavigationPage',
    {...props, title, style: shown ? style : [style, styles.hidden]},
    <PageContext value={{title: title ?? '', goBack}}>{children}</PageContext>,
  );
}

const button = (label: string, onPress: () => void) =>
  createElement('AdwHeaderBarButton', {
    key: label,
    accessible: true,
    role: 'button',
    accessibilityLabel: label,
    onPress,
  });

// An AdwHeaderBar: a back button, on a page a person can go back from, what
// it packs at its start, its title widget, or its title, its page's or its
// dialog's without one, what it packs at its end, and a close button in a
// dialog.
export function AdwHeaderBar({
  title,
  subtitle,
  showEndTitleButtons = true,
  children,
  ...props
}: HeaderBarProps) {
  const page = use(PageContext);
  const dialog = use(DialogContext);
  const slots = Children.toArray(children).filter(isValidElement<{name?: string}>);
  const titleWidget = slots.find(slot => slot.props.name === 'title');
  const shownTitle = title || page?.title || dialog?.title;
  return createElement(
    'AdwHeaderBar',
    {...props, title, subtitle},
    page?.goBack != null && button('Back', page.goBack),
    slots.filter(slot => slot.props.name === 'start'),
    titleWidget ?? [
      shownTitle ? <Text key="title">{shownTitle}</Text> : null,
      subtitle ? <Text key="subtitle">{subtitle}</Text> : null,
    ],
    slots.filter(slot => slot.props.name === 'end'),
    dialog != null && showEndTitleButtons && button('Close', dialog.close),
  );
}

const styles = StyleSheet.create({
  hidden: {display: 'none'},
});
