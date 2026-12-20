import ProgressBarNativeComponent, {type NativeProps} from './ProgressBarNativeComponent';

/** {@link ProgressBar}'s props. */
export type ProgressBarProps = Omit<NativeProps, 'children' | 'progress' | 'text'> & {
  /**
   * How far along the work is, from 0 to 1. Values outside that range show
   * as 0 or 1.
   *
   * @default 0
   */
  progress?: number;
  /** Text it shows above the bar, such as "3 of 10 files". */
  text?: string;
};

/**
 * How far along work of a known length is, such as a download or an export,
 * GTK's `GtkProgressBar`. It fills its parent's width unless its style says
 * otherwise, though never narrower than the theme makes a progress bar.
 * Assistive technologies read its progress as its value. For work
 * whose length isn't known, show an `ActivityIndicator` instead.
 *
 * @example
 * ```tsx
 * <ProgressBar progress={copied / total} text={`${copied} of ${total} files`} />
 * ```
 */
export default function ProgressBar(props: ProgressBarProps) {
  return <ProgressBarNativeComponent {...props} />;
}
