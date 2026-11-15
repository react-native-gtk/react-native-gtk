import {Slot} from '@react-native-gtk/gtk/slot';
import {type ReactNode, useState} from 'react';
import {StyleSheet, type ViewProps} from 'react-native';

import DialogNativeComponent from './DialogNativeComponent';

export type DialogProps = Omit<ViewProps, 'children' | 'style'> & {
  // Whether it is presented, over the window; true unless set, as a Modal's.
  visible?: boolean;
  // The user asked to close it, with Escape, its close button, or a swipe
  // down of a bottom sheet: it stays until `visible` is false.
  onRequestClose?: () => void;
  // It has closed, once it has hidden, as a Modal's.
  onDismiss?: () => void;
  // What its header bars show, and assistive technologies name it by.
  title?: string;
  // The size of its content, which it fills, up to the window's. Without
  // one, it is as wide, or as tall, as what it holds.
  contentWidth?: number;
  contentHeight?: number;
  // A floating dialog, a bottom sheet, or either, as the window's size
  // suits.
  presentationMode?: 'auto' | 'floating' | 'bottom-sheet';
  children?: ReactNode;
};

// An AdwDialog: what it holds, presented over the window while `visible`,
// as a floating dialog, or a bottom sheet on narrow windows. It takes no
// room where it is rendered.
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
      {(visible || closing) && <Slot name="child">{children}</Slot>}
    </DialogNativeComponent>
  );
}

const styles = StyleSheet.create({
  // Out of its parent's layout, where it shows nothing.
  dialog: {position: 'absolute', width: 0, height: 0},
});
