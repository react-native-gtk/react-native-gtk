/**
 * @flow strict
 * @format
 */

import type {PlatformConstantsGtk} from './NativePlatformConstantsGtk';
import type {PlatformSelectSpec, PlatformType} from './PlatformTypes';

import NativePlatformConstantsGtk from './NativePlatformConstantsGtk';

// Android's, on the host's PlatformConstants, whose spec is gtk's own.
// $FlowFixMe[incompatible-type] PlatformType has no member for 'gtk'.
const Platform: PlatformType = {
  __constants: null,
  OS: 'gtk',
  // The GTK version, as iOS's is its system's version.
  // $FlowFixMe[unsafe-getters-setters]
  get Version(): string {
    // $FlowFixMe[object-this-reference]
    return this.constants.gtkVersion;
  },
  // $FlowFixMe[unsafe-getters-setters]
  get constants(): PlatformConstantsGtk {
    // $FlowFixMe[object-this-reference]
    if (this.__constants == null) {
      // $FlowFixMe[object-this-reference]
      this.__constants = NativePlatformConstantsGtk.getConstants();
    }
    // $FlowFixMe[object-this-reference]
    return this.__constants;
  },
  // $FlowFixMe[unsafe-getters-setters]
  get isTesting(): boolean {
    if (__DEV__) {
      // $FlowFixMe[object-this-reference]
      return this.constants.isTesting;
    }
    return false;
  },
  // $FlowFixMe[unsafe-getters-setters]
  get isDisableAnimations(): boolean {
    // $FlowFixMe[object-this-reference]
    return this.isTesting;
  },
  select: <T>(spec: PlatformSelectSpec<T>): T =>
    'gtk' in spec
      ? // $FlowFixMe[incompatible-type]
        spec.gtk
      : 'native' in spec
        ? // $FlowFixMe[incompatible-type]
          spec.native
        : // $FlowFixMe[incompatible-type]
          spec.default,
};

export default Platform;
