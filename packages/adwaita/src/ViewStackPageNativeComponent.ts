import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** What the view stack's `visiblePage` names the page by. */
  name: string;
  /** The page's title, which switchers show. */
  title?: CodegenTypes.WithDefault<string, ''>;
  // The icon theme's icon switchers show, by its name.
  iconName?: CodegenTypes.WithDefault<string, ''>;
  /**
   * A number switchers show next to the page's title, such as unread
   * messages, or none for 0.
   */
  badgeNumber?: CodegenTypes.WithDefault<CodegenTypes.Int32, 0>;
  /** Whether switchers draw the user's attention to the page. */
  needsAttention?: CodegenTypes.WithDefault<boolean, false>;
  /** Whether the page starts a section of a view switcher sidebar. */
  startsSection?: CodegenTypes.WithDefault<boolean, false>;
  /** The title of the section the page starts, if any. */
  sectionTitle?: CodegenTypes.WithDefault<string, ''>;
}

// A page of a view stack, which takes the size GTK gives it. The package's
// shadow node lays it out at that size.
export default codegenNativeComponent<NativeProps>('AdwViewStackPage', {
  interfaceOnly: true,
}) as HostComponent<NativeProps>;
