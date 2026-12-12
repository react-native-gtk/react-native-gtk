import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  // Whether its popover shows.
  visible?: CodegenTypes.WithDefault<boolean, false>;
  // GTK closed the popover while it was visible, as a person asked: Escape,
  // or a press outside it.
  onRequestClose?: CodegenTypes.DirectEventHandler<{}>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Shows or hides the popover, as the props say, after GTK closed it.
  readonly setVisible: (viewRef: React.ElementRef<ComponentType>, visible: boolean) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setVisible'],
});

// A view with a GtkPopover pointing at it, which shows its slot ('popover');
// its other children are its own.
export default codegenNativeComponent<NativeProps>('GtkPopover') as ComponentType;
