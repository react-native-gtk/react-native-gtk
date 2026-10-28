import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import NavigationViewNativeComponent, {
  type NativeProps,
} from './NavigationViewNativeComponent';

export type NavigationViewProps = NativeProps & {
  // Its navigation stack: NavigationPages, from the first page to the one it
  // shows.
  children?: ReactNode;
};

// An AdwNavigationView: a stack of pages, which shows the last. A page added
// at the end slides in over the one before, and pages removed from the end
// slide out; any other change shows at once. The user pops pages from their
// header bars' back buttons, a swipe, Escape, Alt+Left or the mouse's back
// button: the page then sends onPopped, and the app stops rendering it. It
// fills its parent unless its style says otherwise.
export default function NavigationView({style, ...props}: NavigationViewProps) {
  return (
    <NavigationViewNativeComponent
      {...props}
      style={[styles.navigationView, style]}
    />
  );
}

const styles = StyleSheet.create({
  navigationView: {flex: 1},
});
