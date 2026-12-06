import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';
import {StyleSheet} from 'react-native';

import ViewStackNativeComponent, {Commands, type NativeProps} from './ViewStackNativeComponent';

/** {@link ViewStack}'s props. */
export type ViewStackProps = Omit<NativeProps, 'onVisiblePageChange'> & {
  /** Its pages: {@link ViewStackPage}s, in the order switchers show them. */
  children?: ReactNode;
  /**
   * Called when the user switches to the page with this name, from a
   * switcher. The view stack shows `visiblePage`'s page again unless
   * `visiblePage` changes to it, as a `Switch` does with its value.
   */
  onVisiblePageChange?: (name: string) => void;
};

/**
 * Pages, of which it shows one, libadwaita's `AdwViewStack`, which a
 * {@link ViewSwitcher}, a {@link ViewSwitcherBar} or a
 * {@link ViewSwitcherSidebar} switches between: those name it by its
 * `nativeID`. It fills its parent unless its style says otherwise.
 *
 * The tab navigator, of `@react-native-gtk/adwaita-navigation`, and the
 * router's `Tabs` are this view, with React Navigation's API.
 *
 * @example
 * ```tsx
 * <ToolbarView
 *   topBar={<HeaderBar titleWidget={<ViewSwitcher stack="mail" policy="wide" />} />}
 *   bottomBar={<ViewSwitcherBar stack="mail" reveal={narrow} />}>
 *   <ViewStack nativeID="mail" visiblePage={page} onVisiblePageChange={setPage}>
 *     <ViewStackPage name="inbox" title="Inbox" icon={MailUnreadIcon} badgeNumber={3}>
 *       <Inbox />
 *     </ViewStackPage>
 *     <ViewStackPage name="sent" title="Sent" icon={MailSendIcon}>
 *       <Sent />
 *     </ViewStackPage>
 *   </ViewStack>
 * </ToolbarView>
 * ```
 */
export default function ViewStack({
  visiblePage,
  onVisiblePageChange,
  style,
  ...props
}: ViewStackProps) {
  const ref = useRef<React.ComponentRef<typeof ViewStackNativeComponent>>(null);
  // The page the user switched to last, as Switch keeps its native value.
  const [native, setNative] = useState<{page: string | null}>({page: null});
  useLayoutEffect(() => {
    if (native.page != null && native.page !== visiblePage && ref.current != null) {
      Commands.setVisiblePage(ref.current, visiblePage ?? '');
    }
  }, [visiblePage, native]);
  return (
    <ViewStackNativeComponent
      {...props}
      ref={ref}
      visiblePage={visiblePage}
      onVisiblePageChange={event => {
        onVisiblePageChange?.(event.nativeEvent.name);
        setNative({page: event.nativeEvent.name});
      }}
      style={[styles.viewStack, style]}
    />
  );
}

const styles = StyleSheet.create({
  viewStack: {flex: 1},
});
