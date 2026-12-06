import NavigationPageNativeComponent, {type NativeProps} from './NavigationPageNativeComponent';

export type NavigationPageProps = Omit<NativeProps, 'onPopped'> & {
  /**
   * When the user popped it. It stays out of the stack from then on, until
   * the app stops rendering it.
   */
  onPopped?: () => void;
};

/**
 * A page of a [`NavigationView`](/guides/adwaita/#components), which a
 * header bar on it shows the title of, with a back button from the second
 * page on.
 *
 * @example
 * ```tsx
 * <NavigationView>
 *   <NavigationPage key="notes" title="Notes">
 *     <NoteList />
 *   </NavigationPage>
 * </NavigationView>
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
