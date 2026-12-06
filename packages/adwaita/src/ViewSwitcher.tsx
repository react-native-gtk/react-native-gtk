import ViewSwitcherNativeComponent, {type NativeProps} from './ViewSwitcherNativeComponent';

export type ViewSwitcherProps = NativeProps;

/**
 * A row of buttons that switch a [`ViewStack`](/guides/adwaita/#components)'s
 * pages, as a header bar's title shows them.
 *
 * @example
 * ```tsx
 * <HeaderBar titleWidget={<ViewSwitcher stack="mail" policy="wide" />} />
 * ```
 */
export default function ViewSwitcher(props: ViewSwitcherProps) {
  return <ViewSwitcherNativeComponent {...props} />;
}
