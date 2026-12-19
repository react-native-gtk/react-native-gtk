import ViewSwitcherBarNativeComponent, {type NativeProps} from './ViewSwitcherBarNativeComponent';

/** {@link ViewSwitcherBar}'s props. */
export type ViewSwitcherBarProps = NativeProps;

/**
 * A bar of buttons that switch a {@link ViewStack}'s pages, libadwaita's
 * `AdwViewSwitcherBar`, as a toolbar view's `bottomBar`, for windows too
 * narrow for a {@link ViewSwitcher} in the header bar.
 *
 * @example
 * ```tsx
 * <ToolbarView bottomBar={<ViewSwitcherBar stack="mail" reveal={narrow} />}>
 *   <ViewStack nativeID="mail">{pages}</ViewStack>
 * </ToolbarView>
 * ```
 */
export default function ViewSwitcherBar(props: ViewSwitcherBarProps) {
  return <ViewSwitcherBarNativeComponent {...props} />;
}
