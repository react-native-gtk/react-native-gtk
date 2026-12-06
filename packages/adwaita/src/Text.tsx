import {use, useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  Text as ReactNativeText,
  type TextProps as ReactNativeTextProps,
  type TextStyle,
  unstable_TextAncestorContext as TextAncestorContext,
} from 'react-native';

import NativeAdwaitaFonts from './NativeAdwaitaFonts';
import {dimOpacity, numericFontVariant, typography} from './style.generated';

/**
 * libadwaita's [typography styles](https://gnome.pages.gitlab.gnome.org/libadwaita/doc/main/style-classes.html#typography),
 * which change the font: titles from the largest, `title-1`, down,
 * `heading` for a heading in the body, `caption` and `caption-heading` for
 * smaller text, `document` for long text in the desktop's document font,
 * and `monospace` in its monospace font.
 */
export type TextVariant =
  | 'title-1'
  | 'title-2'
  | 'title-3'
  | 'title-4'
  | 'heading'
  | 'body'
  | 'caption-heading'
  | 'caption'
  | 'document'
  | 'monospace';

/** {@link Text}'s props. */
export type TextProps = ReactNativeTextProps & {
  /** Its typography style, as a GTK label's style class gives it. */
  variant?: TextVariant;
  /** Less prominent, as libadwaita's `.dimmed`: for secondary text. */
  dimmed?: boolean;
  /**
   * Digits all as wide, as libadwaita's `.numeric`: for numbers that change,
   * or line up in columns.
   */
  numeric?: boolean;
};

const fonts = NativeAdwaitaFonts.getConstants();

// The desktop's fonts the document and monospace variants have, which
// libadwaita's style manager sets.
const desktopFonts: Partial<Record<TextVariant, {fontFamily: string; fontSize: number}>> = {
  document: {fontFamily: fonts.documentFontFamily, fontSize: fonts.documentFontSize},
  monospace: {fontFamily: fonts.monospaceFontFamily, fontSize: fonts.monospaceFontSize},
};

// A variant's font, as libadwaita's stylesheet gives it: sizes relative to the
// interface font, as GTK's CSS percentages are, and line heights to the
// font's own size.
function variantStyle(variant: TextVariant): TextStyle {
  const style: {fontSize?: number; fontWeight?: TextStyle['fontWeight']; lineHeight?: number} =
    typography[variant];
  const font = desktopFonts[variant] ?? {
    fontSize: fonts.interfaceFontSize * (style.fontSize ?? 1),
  };
  return {
    ...font,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight != null ? font.fontSize * style.lineHeight : undefined,
  };
}

// What text outside any other has, as a GtkLabel: the interface font at its
// size. Its color is the theme's already, as all text's is.
const labelStyle: TextStyle = {
  fontSize: fonts.interfaceFontSize,
};

// .dimmed's opacity, libadwaita's --dim-opacity, which high contrast raises.
function useDimOpacity(): number {
  const [highContrast, setHighContrast] = useState(false);
  useEffect(() => {
    let current = true;
    AccessibilityInfo.isDarkerSystemColorsEnabled().then(enabled => {
      if (current) {
        setHighContrast(enabled);
      }
    });
    const subscription = AccessibilityInfo.addEventListener(
      'darkerSystemColorsChanged',
      setHighContrast,
    );
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);
  return highContrast ? dimOpacity.highContrast : dimOpacity.normal;
}

function DimmedText(props: ReactNativeTextProps) {
  const opacity = useDimOpacity();
  return <ReactNativeText {...props} style={[{opacity}, props.style]} />;
}

/**
 * React Native's `Text`, as a label looks in libadwaita's style: in the
 * desktop's interface font, or in a typography style's, with libadwaita's
 * dimmed and numeric styles. Nested in another text, it takes that one's
 * style, as `Text` does.
 *
 * @example
 * ```tsx
 * <Text variant="title-1">Field Notes</Text>
 * <Text variant="caption" dimmed>
 *   Odile · 2024
 * </Text>
 * <Text numeric>{duration}</Text>
 * ```
 */
export default function Text({variant, dimmed, numeric, style, ...props}: TextProps) {
  // In another text, it takes that one's style, as React Native's Text does.
  const nested = use(TextAncestorContext);
  const textStyle = [
    nested ? null : labelStyle,
    variant != null ? variantStyle(variant) : null,
    numeric ? {fontVariant: [...numericFontVariant]} : null,
    style,
  ];
  return dimmed ? (
    <DimmedText {...props} style={textStyle} />
  ) : (
    <ReactNativeText {...props} style={textStyle} />
  );
}
