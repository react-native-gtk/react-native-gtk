import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import StatusPageNativeComponent, {type NativeProps} from './StatusPageNativeComponent';

/** {@link StatusPage}'s props. */
export type StatusPageProps = Omit<NativeProps, 'iconName'> & {
  /**
   * An icon of `@react-native-gtk/icons`, shown large above the title, such
   * as `icon={ChatBubbleIcon}`.
   */
  icon?: {iconName: string; addToTheme: () => void};
  /** Or the name of an icon in the icon theme. */
  iconName?: string;
  /** What it shows below the description, such as a button. */
  children?: ReactNode;
};

/**
 * An icon, a title and a description, centered, libadwaita's
 * `AdwStatusPage`, for an empty state, or a page with nothing to show yet,
 * with what it holds below them. It fills its parent unless its style says
 * otherwise, and scrolls when that's too small.
 *
 * @example
 * ```tsx
 * <StatusPage
 *   icon={NotebookIcon}
 *   title="No Notes"
 *   description="Notes you write show here">
 *   <Button title="New Note" appearance="suggested" shape="pill" onPress={newNote} />
 * </StatusPage>
 * ```
 */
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
