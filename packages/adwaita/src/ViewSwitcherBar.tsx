import ViewSwitcherBarNativeComponent, {type NativeProps} from './ViewSwitcherBarNativeComponent';

export type ViewSwitcherBarProps = NativeProps;

/**
 * A bar of buttons that switch a [`ViewStack`](/guides/adwaita/#components)'s
 * pages, as a toolbar view's bottom bar, for windows too narrow for a
 * `ViewSwitcher` in the header bar.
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
