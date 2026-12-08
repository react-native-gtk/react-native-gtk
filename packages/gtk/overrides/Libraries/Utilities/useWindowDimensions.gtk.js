/**
 * @flow strict-local
 * @format
 */

// The caller's window's size and scale, as the app has several windows: the
// window's, which RootTagContext names, rather than Dimensions', the active
// window's.
// $FlowFixMe[cannot-resolve-module] The window's module is TypeScript.
export {useWindowDimensions as default} from '../../../components/window';
