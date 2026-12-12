import {codegenNativeComponent, type HostComponent, type ViewProps} from 'react-native';

export interface NativeProps extends ViewProps {
  // Whether it reacts to the pointer and presses, as libadwaita's
  // `.activatable` card does.
  activatable?: boolean;
}

// A view in libadwaita's `.card` style, which GTK draws from the stylesheet,
// under what it holds, which React Native lays out.
export default codegenNativeComponent<NativeProps>('AdwCard') as HostComponent<NativeProps>;
