import type {ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';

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
// them. It fills what its style gives it, usually its parent (`flex: 1`), and
// scrolls when that is too small.
export default function StatusPage({icon, iconName, children, ...props}: StatusPageProps) {
  icon?.addToTheme();
  return (
    <StatusPageNativeComponent {...props} iconName={icon?.iconName ?? iconName}>
      {children != null && <View style={styles.child}>{children}</View>}
    </StatusPageNativeComponent>
  );
}

const styles = StyleSheet.create({
  // Sized to what it holds, which the status page centers below its text.
  child: {position: 'absolute', alignItems: 'center'},
});
