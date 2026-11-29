import {use, useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  PlatformColor,
  Text as ReactNativeText,
  type TextProps as ReactNativeTextProps,
  type TextStyle,
  unstable_TextAncestorContext as TextAncestorContext,
} from 'react-native';

import NativeAdwaitaFonts from './NativeAdwaitaFonts';
import {dimOpacity, numericFontVariant, typography} from './style.generated';

// libadwaita's typography style classes, which change the font
// (https://gnome.pages.gitlab.gnome.org/libadwaita/doc/main/style-classes.html#typography).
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

export type TextProps = ReactNativeTextProps & {
  // The style class it has, as a GtkLabel's.
  variant?: TextVariant;
  // Less prominent, as .dimmed: for secondary text.
  dimmed?: boolean;
  // Digits all as wide, as .numeric: for numbers that change, or line up in
  // columns.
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

// What text outside any other has, as a GtkLabel: the theme's color, and the
// interface font at its size.
const labelStyle: TextStyle = {
  color: PlatformColor('window-fg-color'),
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

// React Native's Text, as a GtkLabel in libadwaita's style looks: in the
// theme's color, in the interface font, or in a variant's.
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
