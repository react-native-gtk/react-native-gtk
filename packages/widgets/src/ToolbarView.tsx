import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import ToolbarViewNativeComponent, {type NativeProps} from './ToolbarViewNativeComponent';

/** {@link ToolbarView}'s props. */
export type ToolbarViewProps = NativeProps & {
  /**
   * The bars above the content, such as a {@link HeaderBar}. A fragment holds
   * more than one, top to bottom.
   */
  topBar?: ReactNode;
  /**
   * The bars below the content, such as a {@link ViewSwitcherBar}. A
   * fragment holds more than one, top to bottom.
   */
  bottomBar?: ReactNode;
  /** The content, which fills the space between the bars. */
  children?: ReactNode;
};

/**
 * A page of a GNOME app's window, libadwaita's `AdwToolbarView`: its content,
 * with its header bar, and any other bars, above or below it. It fills its
 * parent unless its style says otherwise.
 *
 * @example
 * ```tsx
 * <ToolbarView topBar={<HeaderBar title="Notes" />} topBarStyle="raised">
 *   <NoteList />
 * </ToolbarView>
 * ```
 */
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
      <Slot name="content" style={styles.content}>
        {children}
      </Slot>
      {bottomBar}
    </ToolbarViewNativeComponent>
  );
}

const styles = StyleSheet.create({
  toolbarView: {flex: 1},
  content: {flex: 1},
});
