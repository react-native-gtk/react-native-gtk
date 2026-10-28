import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';
import {StyleSheet} from 'react-native';

import ViewStackNativeComponent, {
  Commands,
  type NativeProps,
} from './ViewStackNativeComponent';

export type ViewStackProps = Omit<NativeProps, 'onVisiblePageChange'> & {
  // Its pages: ViewStackPages, in the order switchers show them.
  children?: ReactNode;
  // When the user switched to the page with this name, from a switcher. The
  // view stack shows visiblePage's again unless it changes to it.
  onVisiblePageChange?: (name: string) => void;
};

// An AdwViewStack: pages, of which it shows the one visiblePage names, which
// ViewSwitchers and ViewSwitcherBars that name it by its nativeID switch
// between. It fills its parent unless its style says otherwise.
export default function ViewStack({
  visiblePage,
  onVisiblePageChange,
  style,
  ...props
}: ViewStackProps) {
  const ref = useRef<React.ComponentRef<typeof ViewStackNativeComponent>>(
    null,
  );
  // The page the user switched to last, as Switch keeps its native value.
  const [native, setNative] = useState<{page: string | null}>({page: null});
  useLayoutEffect(() => {
    if (
      native.page != null &&
      native.page !== visiblePage &&
      ref.current != null
    ) {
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
