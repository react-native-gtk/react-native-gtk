import type {ViewProps} from 'react-native';

import SpinnerNativeComponent from './SpinnerNativeComponent';

/** {@link Spinner}'s props. */
export type SpinnerProps = ViewProps;

/**
 * libadwaita's spinner, for what takes a while. It spins while it shows; to
 * stop it, stop rendering it. It's 16 pixels across, or as large as its style
 * makes it, up to 64.
 *
 * @example
 * ```tsx
 * <Spinner style={{width: 32, height: 32}} />
 * ```
 */
export default function Spinner(props: SpinnerProps) {
  return <SpinnerNativeComponent {...props} />;
}
