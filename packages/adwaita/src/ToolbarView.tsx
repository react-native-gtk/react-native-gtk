import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import ToolbarViewContentNativeComponent from './ToolbarViewContentNativeComponent';
import ToolbarViewNativeComponent, {
  type NativeProps,
} from './ToolbarViewNativeComponent';

export type ToolbarViewProps = NativeProps & {
  // The bars above the content, such as a HeaderBar. A fragment holds more
  // than one, top to bottom.
  topBar?: ReactNode;
  // The bars below the content.
  bottomBar?: ReactNode;
  // The content, which fills the space between the bars.
  children?: ReactNode;
};

// An AdwToolbarView: the content of a GNOME app's window, with its header
// bar, and any other bars, above or below it. It fills its parent unless its
// style says otherwise.
export default function ToolbarView({
  topBar,
  bottomBar,
  children,
  style,
  ...props
}: ToolbarViewProps) {
  return (
    <ToolbarViewNativeComponent {...props} style={[styles.toolbarView, style]}>
      {topBar}
      <ToolbarViewContentNativeComponent style={styles.content}>
        {children}
      </ToolbarViewContentNativeComponent>
      {bottomBar}
    </ToolbarViewNativeComponent>
  );
}

const styles = StyleSheet.create({
  toolbarView: {flex: 1},
  content: {flex: 1},
});
