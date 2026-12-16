import type * as React from 'react';
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export type ToastEvent = Readonly<{
  // The toast's ID, which addToast gave it.
  id: CodegenTypes.Int32;
}>;

export interface NativeProps extends ViewProps {
  // A toast's button was pressed, before it's dismissed.
  onToastButtonPress?: CodegenTypes.DirectEventHandler<ToastEvent>;
  // A toast was dismissed: it timed out, or was closed, or its button was
  // pressed, or dismissToast dismissed it.
  onToastDismiss?: CodegenTypes.DirectEventHandler<ToastEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  // Shows a toast, or queues it, by an ID of the JavaScript's own, with a
  // button unless its label is empty, for `timeout` seconds, or until it's
  // dismissed for 0.
  readonly addToast: (
    viewRef: React.ElementRef<ComponentType>,
    id: CodegenTypes.Int32,
    title: string,
    buttonLabel: string,
    highPriority: boolean,
    timeout: CodegenTypes.Int32,
  ) => void;
  readonly dismissToast: (viewRef: React.ElementRef<ComponentType>, id: CodegenTypes.Int32) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['addToast', 'dismissToast'],
});

// An AdwToastOverlay: shows toasts over what it holds, its slot ('child').
export default codegenNativeComponent<NativeProps>('AdwToastOverlay') as ComponentType;
