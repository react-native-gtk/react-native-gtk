import type {NativeProps} from '../src/TitleBarNativeComponent';

// Nothing a person perceives in the app's views: the window's title bar is
// the window's, outside what a test renders.
export default function GtkTitleBar(_props: NativeProps) {
  return null;
}
