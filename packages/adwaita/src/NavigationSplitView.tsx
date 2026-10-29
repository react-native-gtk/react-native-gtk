import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';
import {StyleSheet} from 'react-native';

import NavigationSplitViewNativeComponent, {
  Commands,
  type NativeProps,
} from './NavigationSplitViewNativeComponent';

export type NavigationSplitViewProps = Omit<
  NativeProps,
  'onShowContentChange'
> & {
  // Its sidebar and its content: two NavigationPages, in that order.
  children?: ReactNode;
  // When the user went back from the content to the sidebar while
  // collapsed. It shows showContent's page again unless it changes.
  onShowContentChange?: (showContent: boolean) => void;
};

// An AdwNavigationSplitView: a sidebar beside its content, or, collapsed,
// as narrow windows show it, one of them, which showContent picks, with a
// back button in the content's header bar. It fills its parent unless its
// style says otherwise.
export default function NavigationSplitView({
  showContent: showContentProp,
  onShowContentChange,
  style,
  ...props
}: NavigationSplitViewProps) {
  const showContent = showContentProp ?? false;
  const ref = useRef<React.ComponentRef<
    typeof NavigationSplitViewNativeComponent
  > | null>(null);
  // Where the user went last, as Switch keeps its native value.
  const [native, setNative] = useState<{showContent: boolean | null}>({
    showContent: null,
  });
  useLayoutEffect(() => {
    if (
      native.showContent != null &&
      native.showContent !== showContent &&
      ref.current != null
    ) {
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
