import NavigationPageNativeComponent, {type NativeProps} from './NavigationPageNativeComponent';

/** {@link NavigationPage}'s props. */
export type NavigationPageProps = Omit<NativeProps, 'onPopped'> & {
  /**
   * Called when the user pops the page. It stays out of the stack from then
   * on, until the app stops rendering it.
   */
  onPopped?: () => void;
};

/**
 * A page of a {@link NavigationView}, or a {@link NavigationSplitView}'s
 * sidebar or content, libadwaita's `AdwNavigationPage`. A header bar on it
 * shows its title, with a back button from the second page on. It takes the
 * size GTK gives it.
 *
 * @example
 * ```tsx
 * <NavigationPage key="note" title="Groceries" onPopped={() => setOpened(null)}>
 *   <ToolbarView topBar={<HeaderBar />}>
 *     <Note />
 *   </ToolbarView>
 * </NavigationPage>
 * ```
 */
export default function NavigationPage({onPopped, ...props}: NavigationPageProps) {
  return (
    <NavigationPageNativeComponent
      {...props}
      onPopped={onPopped != null ? () => onPopped() : undefined}
    />
  );
}
