import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // Whether it is presented, over the window.
  visible?: CodegenTypes.WithDefault<boolean, true>;
  // What its header bars show, and assistive technologies name it by.
  title?: CodegenTypes.WithDefault<string, ''>;
  // The size of its content, or 0 for as large as what it holds.
  contentWidth?: CodegenTypes.WithDefault<CodegenTypes.Float, 0>;
  contentHeight?: CodegenTypes.WithDefault<CodegenTypes.Float, 0>;
  presentationMode?: CodegenTypes.WithDefault<'auto' | 'floating' | 'bottom-sheet', 'auto'>;
  // The user asked to close it: Escape, its close button, or a swipe down
  // of a bottom sheet.
  onRequestClose?: CodegenTypes.DirectEventHandler<{}>;
  // It has closed, once it has hidden.
  onDismiss?: CodegenTypes.DirectEventHandler<{}>;
}

// An AdwDialog, presented over the window while visible, with what it holds,
// a slot ('child').
export default codegenNativeComponent<NativeProps>('AdwDialog') as HostComponent<NativeProps>;
