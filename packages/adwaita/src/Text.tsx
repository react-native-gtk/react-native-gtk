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

// As libadwaita's stylesheet, _labels.scss, sizes them: relative to the
// interface font, as GTK's CSS percentages are. A line height of 140% is 1.4
// times the font's size in GTK's CSS.
function variantStyle(variant: TextVariant): TextStyle {
  const size = fonts.interfaceFontSize;
  switch (variant) {
    case 'title-1':
      return {fontSize: size * 1.81, fontWeight: '800'};
    case 'title-2':
      return {fontSize: size * 1.36, fontWeight: '800'};
    case 'title-3':
      return {fontSize: size * 1.36, fontWeight: '700'};
    case 'title-4':
      return {fontSize: size * 1.18, fontWeight: '700'};
    case 'heading':
      return {fontSize: size, fontWeight: '700'};
    case 'body':
      return {fontSize: size, fontWeight: '400', lineHeight: size * 1.4};
    case 'caption-heading':
      return {fontSize: size * 0.82, fontWeight: '700'};
    case 'caption':
      return {fontSize: size * 0.82, fontWeight: '400', lineHeight: size * 0.82 * 1.4};
    case 'document':
      return {
        fontFamily: fonts.documentFontFamily,
        fontSize: fonts.documentFontSize,
        lineHeight: fonts.documentFontSize * 1.4,
      };
    case 'monospace':
      return {fontFamily: fonts.monospaceFontFamily, fontSize: fonts.monospaceFontSize};
  }
}

// What text outside any other has, as a GtkLabel: the theme's color, and the
// interface font at its size.
const labelStyle: TextStyle = {
  color: PlatformColor('window-fg-color'),
  fontSize: fonts.interfaceFontSize,
};

// libadwaita's --dim-opacity, which high contrast raises.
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
  return highContrast ? 0.9 : 0.55;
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
    numeric ? {fontVariant: ['tabular-nums' as const]} : null,
    style,
  ];
  return dimmed ? (
    <DimmedText {...props} style={textStyle} />
  ) : (
    <ReactNativeText {...props} style={textStyle} />
  );
}
