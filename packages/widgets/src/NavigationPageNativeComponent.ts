import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /**
   * The title, which a header bar on the page shows, and the back button's
   * menu names it by.
   */
  title?: CodegenTypes.WithDefault<string, ''>;
  /**
   * Whether the user can pop it: from its header bar's back button, a swipe,
   * Escape, Alt+Left or the mouse's back button.
   */
  canPop?: CodegenTypes.WithDefault<boolean, true>;
  // When the user popped it. It stays out of the stack from then on, until
  // the app stops rendering it.
  onPopped?: CodegenTypes.DirectEventHandler<null>;
}

// An AdwNavigationPage, a page of a navigation view, which takes the size
// GTK gives it. The package's shadow node lays it out at that size.
export default codegenNativeComponent<NativeProps>('AdwNavigationPage', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
