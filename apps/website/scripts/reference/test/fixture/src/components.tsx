import type {ReactNode} from 'react';
import {Text, type TextProps, View} from 'react-native';

export type CardProps = {
  /** The card's title. */
  title: string;
  /**
   * An icon of `@react-native-gtk/icons`.
   */
  icon?: {iconName: string; addToTheme: () => void};
  /** How wide it is. */
  width?: number;
  /**
   * How it looks.
   *
   * @default 'flat'
   */
  appearance?: 'flat' | 'raised';
  children?: ReactNode;
};

/**
 * A card, with a title.
 *
 * It holds anything.
 *
 * @example
 * ```tsx
 * <Card title="Hello" />
 * ```
 */
export function Card({title, width = 100, appearance = 'raised', children}: CardProps) {
  return (
    <View style={{width}}>
      <Text>{title}</Text>
      {appearance}
      {children}
    </View>
  );
}

/** A card's item. */
function CardItem({
  label,
}: {
  /** What it says. */
  label: string;
}) {
  return <Text>{label}</Text>;
}

Card.Item = CardItem;

/** A label, with Text's props. */
export function Label({
  emphasized,
  ...props
}: Omit<TextProps, 'children'> & {
  /** Whether it stands out. */
  emphasized?: boolean;
  /** What it says. */
  children: string;
}) {
  return <Text {...props}>{emphasized ? '!' : ''}</Text>;
}
