import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // The button's text.
  label: string;
  // When the button is clicked, or activated from the keyboard.
  onClicked?: CodegenTypes.DirectEventHandler<null>;
}

// A GTK button, which the package's component view shows.
export default codegenNativeComponent<NativeProps>(
  'TestButton',
) as HostComponent<NativeProps>;
