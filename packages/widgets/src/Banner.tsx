import type {ViewProps} from 'react-native';

import BannerNativeComponent from './BannerNativeComponent';

/** {@link Banner}'s props. */
export type BannerProps = Omit<ViewProps, 'children'> & {
  /** What it reports, such as `'Offline'`. */
  title: string;
  /** Its button's label, such as `'Reconnect'`. Without one, it has no button. */
  buttonLabel?: string;
  /** Called when a person presses its button. */
  onButtonPress?: () => void;
  /**
   * Whether it shows. A change slides it in or out, and what's below it moves
   * with it, as libadwaita animates it: keep it rendered, and set this from
   * the state it reports.
   *
   * @default true
   */
  revealed?: boolean;
};

/**
 * A strip across the top of a page that reports a lasting state, such as
 * being offline, with a button to act on it, libadwaita's `AdwBanner`. It
 * stays until the state changes, so the app shows and hides it with
 * `revealed`. It usually goes under the header bar, as a top bar of a
 * {@link ToolbarView}. GTK sizes it: as wide as it's laid out, and as tall as
 * its title wraps to.
 *
 * @example
 * ```tsx
 * <ToolbarView
 *   topBar={
 *     <>
 *       <HeaderBar title="Mail" />
 *       <Banner
 *         title="Offline"
 *         buttonLabel="Reconnect"
 *         onButtonPress={reconnect}
 *         revealed={!online}
 *       />
 *     </>
 *   }>
 *   <Inbox />
 * </ToolbarView>
 * ```
 */
export default function Banner({onButtonPress, ...props}: BannerProps) {
  return <BannerNativeComponent {...props} onButtonPress={() => onButtonPress?.()} />;
}
