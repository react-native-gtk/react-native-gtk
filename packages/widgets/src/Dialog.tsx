import {Slot} from '@react-native-gtk/gtk/slot';
import {type ReactNode, useState} from 'react';
import {StyleSheet, type ViewProps} from 'react-native';

import {InDialogContext} from './DialogContext';
import DialogNativeComponent from './DialogNativeComponent';

/** {@link Dialog}'s props. */
export type DialogProps = Omit<ViewProps, 'children' | 'style'> & {
  /** Whether it's presented over the window, as a `Modal`'s. */
  visible?: boolean;
  /**
   * Called when the user asks to close it: with Escape, its close button, or
   * a swipe down of a bottom sheet. It stays until `visible` is false.
   */
  onRequestClose?: () => void;
  /** Called once it has closed and hidden, as a `Modal`'s. */
  onDismiss?: () => void;
  /** Its title, which its header bars show, and assistive technologies name it by. */
  title?: string;
  /**
   * The width of its content, which it fills, up to the window's. Without
   * one, it's as wide as what it holds.
   */
  contentWidth?: number;
  /**
   * The height of its content, which it fills, up to the window's. Without
   * one, it's as tall as what it holds.
   */
  contentHeight?: number;
  /**
   * A floating dialog, a bottom sheet, or either, as the window's size suits:
   * a bottom sheet on a narrow window.
   *
   * @default 'auto'
   */
  presentationMode?: 'auto' | 'floating' | 'bottom-sheet';
  /**
   * What it shows, usually a {@link ToolbarView} with a {@link HeaderBar},
   * which fills the dialog, so the dialog needs a `contentHeight`.
   */
  children?: ReactNode;
};

/**
 * A dialog over the window, libadwaita's `AdwDialog`, which shows what it
 * holds while `visible`: floating, or as a bottom sheet on a narrow window.
 * It takes no room where it's rendered. While it shows, the window takes no
 * input but the dialog's, and closing the window asks to close the dialog
 * first.
 *
 * @example
 * ```tsx
 * <Dialog
 *   title="Rename Note"
 *   visible={renaming}
 *   onRequestClose={() => setRenaming(false)}
 *   contentWidth={360}
 *   contentHeight={140}>
 *   <ToolbarView topBar={<HeaderBar />}>
 *     <BoxedList>
 *       <EntryRow title="Title" value={title} onChangeText={setTitle} />
 *     </BoxedList>
 *   </ToolbarView>
 * </Dialog>
 * ```
 */
export default function Dialog({
  visible = true,
  onDismiss,
  contentWidth,
  contentHeight,
  children,
  ...props
}: DialogProps) {
  // Its content stays while it closes, as a Modal's does.
  const [closing, setClosing] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    setClosing(!visible);
  }
  return (
    <DialogNativeComponent
      {...props}
      visible={visible}
      contentWidth={contentWidth}
      contentHeight={contentHeight}
      onDismiss={() => {
        setClosing(false);
        onDismiss?.();
      }}
      style={styles.dialog}>
      {(visible || closing) && (
        <Slot name="child">
          <InDialogContext.Provider value>{children}</InDialogContext.Provider>
        </Slot>
      )}
    </DialogNativeComponent>
  );
}

const styles = StyleSheet.create({
  // Out of its parent's layout, where it shows nothing.
  dialog: {position: 'absolute', width: 0, height: 0},
});
