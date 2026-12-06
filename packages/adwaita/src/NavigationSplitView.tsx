import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';
import {StyleSheet} from 'react-native';

import NavigationSplitViewNativeComponent, {
  Commands,
  type NativeProps,
} from './NavigationSplitViewNativeComponent';

/** {@link NavigationSplitView}'s props. */
export type NavigationSplitViewProps = Omit<NativeProps, 'onShowContentChange'> & {
  /** Its sidebar and its content: two {@link NavigationPage}s, in that order. */
  children?: ReactNode;
  /**
   * Called when the user goes back from the content to the sidebar while
   * it's collapsed. It shows `showContent`'s page again unless `showContent`
   * changes, as a `Switch` does with its value.
   */
  onShowContentChange?: (showContent: boolean) => void;
};

/**
 * A sidebar beside its content, libadwaita's `AdwNavigationSplitView`. While
 * `collapsed`, as narrow windows show it, it shows one of them, which
 * `showContent` picks, with a back button in the content's header bar. It
 * fills its parent unless its style says otherwise.
 *
 * The sidebar navigator, of `@react-native-gtk/adwaita-navigation`, and the
 * router's `Sidebar` are this view, with a {@link ViewSwitcherSidebar}, and
 * React Navigation's API.
 *
 * @example
 * ```tsx
 * const {width} = useWindowDimensions();
 *
 * <NavigationSplitView
 *   collapsed={width < 600}
 *   showContent={opened != null}
 *   onShowContentChange={shown => !shown && setOpened(null)}>
 *   <NavigationPage title="Notes">
 *     <ToolbarView topBar={<HeaderBar />}>
 *       <NoteList onOpen={setOpened} />
 *     </ToolbarView>
 *   </NavigationPage>
 *   <NavigationPage title={opened?.title ?? ''}>
 *     <ToolbarView topBar={<HeaderBar />}>
 *       <Note note={opened} />
 *     </ToolbarView>
 *   </NavigationPage>
 * </NavigationSplitView>
 * ```
 */
export default function NavigationSplitView({
  showContent: showContentProp,
  onShowContentChange,
  style,
  ...props
}: NavigationSplitViewProps) {
  const showContent = showContentProp ?? false;
  const ref = useRef<React.ComponentRef<typeof NavigationSplitViewNativeComponent> | null>(null);
  // Where the user went last, as Switch keeps its native value.
  const [native, setNative] = useState<{showContent: boolean | null}>({
    showContent: null,
  });
  useLayoutEffect(() => {
    if (native.showContent != null && native.showContent !== showContent && ref.current != null) {
      Commands.setShowContent(ref.current, showContent);
    }
  }, [showContent, native]);
  return (
    <NavigationSplitViewNativeComponent
      {...props}
      ref={ref}
      showContent={showContent}
      onShowContentChange={event => {
        onShowContentChange?.(event.nativeEvent.showContent);
        setNative({showContent: event.nativeEvent.showContent});
      }}
      style={[styles.splitView, style]}
    />
  );
}

const styles = StyleSheet.create({
  splitView: {flex: 1},
});
