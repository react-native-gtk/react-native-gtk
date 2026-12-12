import {useMemo} from 'react';
import {StyleSheet, usePressability, type ViewProps} from 'react-native';

import CardNativeComponent from './CardNativeComponent';
import {cardBorderRadius} from './style.generated';

/** {@link Card}'s props. */
export type CardProps = ViewProps & {
  /**
   * Called when a person presses it: a click, a tap, or Enter or Space while
   * it has the keyboard focus. With it, the card is a button, which
   * highlights under the pointer and as it's pressed, and takes the keyboard
   * focus, as libadwaita's activatable cards do. Give it an
   * `accessibilityLabel` when what it holds doesn't name it.
   */
  onPress?: () => void;
};

/**
 * A raised, rounded background that sets what it holds apart, libadwaita's
 * `.card` style, which the theme draws in light, dark and high contrast. It
 * lays out what it holds as a `View` does, so give it the padding its content
 * needs. Text in it takes the card's color, and its corners clip what it
 * holds with `overflow: 'hidden'`, as an image at its top.
 *
 * @example
 * ```tsx
 * <Card style={{padding: 12}}>
 *   <Text variant="heading">Morning Run</Text>
 *   <Text dimmed>5.2 km</Text>
 * </Card>
 * <Card onPress={openAlbum} style={{padding: 12}}>
 *   <Text>Holidays</Text>
 * </Card>
 * ```
 */
export function Card({onPress, onFocus, onBlur, style, ...props}: CardProps) {
  // As Pressable's: its handlers take the place of the view's focus handlers,
  // so they call the app's.
  const config = useMemo(
    () => (onPress != null ? {onPress, onFocus, onBlur} : null),
    [onPress, onFocus, onBlur],
  );
  const pressability = usePressability(config);
  // Pressability keeps its handlers once it has them, so they go with onPress.
  const pressable = onPress != null && {
    accessible: props.accessible ?? true,
    accessibilityRole: props.accessibilityRole ?? 'button',
    focusable: props.focusable ?? true,
    ...pressability,
  };
  return (
    <CardNativeComponent
      {...props}
      onFocus={onFocus}
      onBlur={onBlur}
      {...pressable}
      activatable={onPress != null}
      style={[styles.card, style]}
    />
  );
}

const styles = StyleSheet.create({
  card: {borderRadius: cardBorderRadius},
});
