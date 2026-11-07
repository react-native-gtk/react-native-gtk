import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import StatusPageNativeComponent, {type NativeProps} from './StatusPageNativeComponent';

export type StatusPageProps = Omit<NativeProps, 'iconName'> & {
  // An icon of `@react-native-gtk/icons`, such as `icon={ChatBubbleIcon}`.
  icon?: {iconName: string; addToTheme: () => void};
  // Or the name of one in the icon theme.
  iconName?: string;
  // What it shows below the description, such as a button.
  children?: ReactNode;
};

// An AdwStatusPage: an icon, a title and a description, centered, for an
// empty state or a page with nothing to show yet, with what it holds below
// them. It fills its parent unless its style says otherwise, and scrolls when
// that is too small.
export default function StatusPage({icon, iconName, children, style, ...props}: StatusPageProps) {
  icon?.addToTheme();
  return (
    <StatusPageNativeComponent
      {...props}
      iconName={icon?.iconName ?? iconName}
      style={[styles.page, style]}>
      {children != null && (
        <Slot name="child" style={styles.child}>
          {children}
        </Slot>
      )}
    </StatusPageNativeComponent>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1},
  // What it holds, centered on each other, as the status page centers it.
  child: {alignItems: 'center'},
});
