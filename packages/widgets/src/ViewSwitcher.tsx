import ViewSwitcherNativeComponent, {type NativeProps} from './ViewSwitcherNativeComponent';

/** {@link ViewSwitcher}'s props. */
export type ViewSwitcherProps = NativeProps;

/**
 * Buttons that switch a {@link ViewStack}'s pages, libadwaita's
 * `AdwViewSwitcher`, as a header bar's `titleWidget`.
 *
 * @example
 * ```tsx
 * <HeaderBar titleWidget={<ViewSwitcher stack="mail" policy="wide" />} />
 * ```
 */
export default function ViewSwitcher(props: ViewSwitcherProps) {
  return <ViewSwitcherNativeComponent {...props} />;
}
