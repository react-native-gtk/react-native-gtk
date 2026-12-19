import {StyleSheet} from 'react-native';

import GtkTitleBar from './TitleBarNativeComponent';

/** {@link TitleBar}'s props. */
export type TitleBarProps = {
  /**
   * Whether the window's title bar hides, while the `TitleBar` is mounted
   * and shows.
   *
   * @default false
   */
  hidden?: boolean;
};

/**
 * The window's title bar: what a desktop window has where a phone has its
 * status bar, as React Native's
 * [`StatusBar`](https://reactnative.dev/docs/statusbar) controls that. The
 * title bar shows the window's title, the window's controls, such as its close
 * button, and lets a person drag the window. A window shows one unless the app
 * hides it, and none in full screen.
 *
 * A `TitleBar` renders nothing. It asks the window it's in, while it's
 * mounted and shows, as on a screen that isn't covered or left behind by
 * navigation. Several can be mounted: the last mounted wins, so each screen can
 * ask for its own, and the screen before's comes back as a screen goes.
 *
 * Hide the title bar to draw your own, such as a header bar of
 * `@react-native-gtk/adwaita`, which hides it as it shows. A window without
 * its title bar has no close button unless the app draws one.
 *
 * @example
 * ```tsx
 * function Player() {
 *   return (
 *     <>
 *       <TitleBar hidden />
 *       <VideoView player={player} />
 *     </>
 *   );
 * }
 * ```
 */
export function TitleBar({hidden = false}: TitleBarProps) {
  return <GtkTitleBar hidden={hidden} style={styles.titleBar} />;
}

const styles = StyleSheet.create({
  // Out of its parent's layout, which it takes no place in.
  titleBar: {position: 'absolute'},
});
