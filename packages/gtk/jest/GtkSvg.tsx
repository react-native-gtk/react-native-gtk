import {createElement} from 'react';

import type {NativeProps} from '../components/svg/SvgNativeComponent';

// A GtkSvgWidget: an image, named by its label, which Svg gives it with the
// role, or decoration, which assistive technologies don't see.
export default function GtkSvg(props: NativeProps) {
  return createElement('GtkSvg', {...props, accessible: props.role === 'img'});
}
