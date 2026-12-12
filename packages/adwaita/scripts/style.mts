/**
 * The package's generated style, from libadwaita's stylesheet, as the library
 * ships it in the GNOME SDK the platform targets: src/style.generated.ts, the
 * values its JavaScript takes, and gtk/AdwaitaTheme.generated.h, the colors
 * and placeholder opacity the host draws with. generate-style.mts writes
 * them, and test/style.test.mts checks they are current.
 */

import path from 'node:path';

import {
  Stylesheet,
  type ThemeColor,
  VARIANTS,
  type Variant,
  cppFloat,
  cppRGBA,
  pixels,
  ratio,
  sameInEach,
  sdkName,
  sdkResource,
  sdkVersion,
  variantName,
} from '../../gtk/scripts/stylesheet.mts';

export const STYLE_FILE = path.resolve(import.meta.dirname, '../src/style.generated.ts');
export const THEME_FILE = path.resolve(import.meta.dirname, '../gtk/AdwaitaTheme.generated.h');

// libadwaita's typography style classes, as Text's variants.
const TYPOGRAPHY = [
  'title-1',
  'title-2',
  'title-3',
  'title-4',
  'heading',
  'body',
  'caption-heading',
  'caption',
  'document',
  'monospace',
];

// The classes whose font the style manager sets at runtime, from the desktop's
// settings, through these variables; NativeAdwaitaFonts gives the host's.
const RUNTIME_FONTS: Record<string, Record<string, string>> = {
  document: {
    'font-family': 'var(--document-font-family)',
    'font-size': 'var(--document-font-size)',
  },
  monospace: {
    'font-family': 'var(--monospace-font-family)',
    'font-size': 'var(--monospace-font-size)',
  },
};

// A value that must be the same in each of `variants`.
function same<T>(variants: Variant[], read: (variant: Variant) => T, what: string): T {
  const values = variants.map(read);
  for (const [index, value] of values.entries()) {
    if (JSON.stringify(value) !== JSON.stringify(values[0])) {
      throw new Error(
        `${what} is ${JSON.stringify(values[0])} ${variantName(variants[0])}, but ` +
          `${JSON.stringify(value)} ${variantName(variants[index])}: the generated style ` +
          'needs to tell them apart.',
      );
    }
  }
  return values[0];
}

type Typography = {fontSize?: number; fontWeight?: string; lineHeight?: number};

function typography(stylesheet: Stylesheet, variant: Variant, selector: string): Typography {
  const declared = stylesheet.declarations(selector, variant);
  const runtime = RUNTIME_FONTS[selector.slice(1)] ?? {};
  for (const [property, expected] of Object.entries(runtime)) {
    if (declared.get(property) !== expected) {
      throw new Error(
        `libadwaita's ${selector} sets ${property} to ${declared.get(property)}, ` +
          `not ${expected}, which NativeAdwaitaFonts gives.`,
      );
    }
  }
  const style: Typography = {};
  for (const property of declared.keys()) {
    if (property in runtime) {
      continue;
    }
    const value = stylesheet.value(selector, property, variant);
    if (property === 'font-size') {
      style.fontSize = ratio(value);
    } else if (property === 'font-weight') {
      style.fontWeight = value;
    } else if (property === 'line-height') {
      style.lineHeight = ratio(value);
    } else {
      throw new Error(`libadwaita's ${selector} sets ${property}, which Text doesn't apply.`);
    }
  }
  return style;
}

const readStylesheet = () => ({
  stylesheet: new Stylesheet(
    "libadwaita's stylesheet",
    sdkResource('libadwaita-1.so.0', '/org/gnome/Adwaita/styles/gtk.css'),
  ),
  version: sdkVersion('libadwaita-1'),
});

// The generated JavaScript's text.
export function generateStyle(): string {
  const {stylesheet, version} = readStylesheet();

  const variants = Object.fromEntries(
    TYPOGRAPHY.map(name => [
      name,
      same(VARIANTS, variant => typography(stylesheet, variant, `.${name}`), `.${name}`),
    ]),
  );
  const numeric = same(
    VARIANTS,
    variant => stylesheet.value('.numeric', 'font-variant-numeric', variant).split(/\s+/),
    '.numeric',
  );
  const dimOpacity = (highContrast: boolean) =>
    same(
      VARIANTS.filter(variant => variant.highContrast === highContrast),
      variant => ratio(stylesheet.value('.dimmed', 'opacity', variant)),
      '.dimmed',
    );
  const cardBorderRadius = same(
    VARIANTS,
    variant => pixels(stylesheet.value('.card', 'border-radius', variant)),
    '.card',
  );

  return `// Generated from libadwaita ${version}'s stylesheet, in ${sdkName()}, by
// scripts/generate-style.mts: don't edit it, run that.

// The typography style classes: font sizes and line heights as ratios, of the
// interface font and of the font's own size, as GTK's CSS percentages are.
export const typography = ${JSON.stringify(variants, null, 2)} as const;

// .numeric's font variant.
export const numericFontVariant = ${JSON.stringify(numeric)} as const;

// .dimmed's opacity, libadwaita's --dim-opacity, which high contrast raises.
export const dimOpacity = {normal: ${dimOpacity(false)}, highContrast: ${dimOpacity(true)}} as const;

// .card's corner radius, in pixels, which clips what a card holds.
export const cardBorderRadius = ${cardBorderRadius};
`;
}

// The colors libadwaita's style manager sets at runtime: the accent the user
// picked, which adw_style_manager_get_accent_color_rgba gives, and its
// foreground, white, as that function documents.
const RUNTIME_COLORS = {
  accent_bg_color: {kind: 'runtime', name: 'accent'},
  accent_fg_color: {kind: 'fixed', rgba: [1, 1, 1, 1]},
} satisfies Record<string, ThemeColor>;

// What a placeholder is dimmed with.
const PLACEHOLDER = 'entry > text > placeholder';
// The class of an image at GTK's normal icon size.
const NORMAL_ICONS = '.normal-icons';
// A link in a label, with the keyboard's focus.
const LINK = 'link';
const FOCUSED_LINK = 'link:focus:focus-visible';
// A color of the table, made translucent, as the outline's is.
const FADED_COLOR = /^color-mix\(in srgb, var\(--([\w-]+)\) ([\d.]+)%, transparent\)$/;

// How the host gets a color, as AdwaitaTheme.generated.h's ColorSource.
function colorSource(color: ThemeColor): string {
  if (color.kind === 'fixed') {
    return 'Fixed';
  }
  if (color.kind === 'runtime') {
    return 'Accent';
  }
  if (color.kind === 'standalone' && color.of.kind === 'fixed') {
    return 'Standalone';
  }
  if (color.kind === 'standalone' && color.of.kind === 'runtime') {
    return 'AccentStandalone';
  }
  throw new Error(`A color the host can't make: ${JSON.stringify(color)}`);
}

// The generated C++'s text.
export function generateTheme(): string {
  const {stylesheet, version} = readStylesheet();
  const names = [
    ...new Set(VARIANTS.flatMap(variant => [...stylesheet.declarations(':root', variant).keys()])),
  ]
    .filter(name => name.startsWith('--'))
    .sort();
  const colors: string[] = [];
  const unfixed: string[] = [];
  for (const name of names) {
    const values = VARIANTS.map(variant =>
      stylesheet.color(`var(${name})`, variant, RUNTIME_COLORS),
    );
    if (values.every(value => value == null)) {
      continue;
    }
    if (values.some(value => value?.kind === 'current')) {
      unfixed.push(name);
      continue;
    }
    const sources = values.map(value => {
      if (value == null) {
        throw new Error(`libadwaita's ${name} is a color in some variants only.`);
      }
      return colorSource(value);
    });
    const source = same(VARIANTS, variant => sources[VARIANTS.indexOf(variant)], name);
    // What the host starts from: the color, or the background a standalone
    // color is made of.
    const rgbas = values.map(value => {
      const fixed = value?.kind === 'standalone' ? value.of : value;
      return fixed?.kind === 'fixed' ? cppRGBA(fixed.rgba) : '{}';
    });
    colors.push(`    {"${name.slice(2)}", ColorSource::${source}, {{${rgbas.join(', ')}}}},`);
  }
  const placeholderOpacity = VARIANTS.map(variant =>
    cppFloat(ratio(stylesheet.value(PLACEHOLDER, 'opacity', variant))),
  );
  const focusedLinkOutline = VARIANTS.map(variant => {
    if (stylesheet.declarations(LINK, variant).has('border-radius')) {
      throw new Error(`libadwaita's ${LINK} has a border-radius, which its outline follows.`);
    }
    const color = stylesheet.declarations(FOCUSED_LINK, variant).get('outline-color') ?? '';
    const faded = FADED_COLOR.exec(color);
    if (faded == null || !names.includes(`--${faded[1]}`)) {
      throw new Error(
        `libadwaita's ${FOCUSED_LINK} has the outline-color ${color}, not a color of ` +
          `the table made translucent (${variantName(variant)}).`,
      );
    }
    const width = pixels(stylesheet.value(FOCUSED_LINK, 'outline-width', variant));
    const offset = pixels(stylesheet.value(FOCUSED_LINK, 'outline-offset', variant));
    return `{"${faded[1]}", ${cppFloat(ratio(`${faded[2]}%`))}, ${cppFloat(width)}, ${cppFloat(offset)}}`;
  });
  const normalIconSize = sameInEach(
    variant => pixels(stylesheet.value(NORMAL_ICONS, '-gtk-icon-size', variant)),
    `libadwaita's ${NORMAL_ICONS}`,
  );

  return `// Generated from libadwaita ${version}'s stylesheet, in ${sdkName()}, by
// packages/adwaita/scripts/generate-style.mts: don't edit it, run that.

#pragma once

// clang-format off

#include <gdk/gdk.h>

#include <array>
#include <string_view>

namespace rngtk::adwaita::generated {

// Where a color comes from.
enum class ColorSource {
  // The stylesheet's, in \`variants\`.
  Fixed,
  // The accent the user picked.
  Accent,
  // adw_rgba_to_standalone of the background in \`variants\`.
  Standalone,
  // adw_rgba_to_standalone of the accent.
  AccentStandalone,
};

// An outline: the color of the table it takes, at an opacity, its width, and
// how far out from the box it starts, inside it for less than zero.
struct AdwaitaThemeOutline {
  std::string_view color;
  float opacity;
  float width;
  float offset;
};

// A color libadwaita's stylesheet has, by its variable's name without its
// dashes, PlatformColor's, in each variant, in ThemeVariant::index's order.
struct AdwaitaThemeColor {
  std::string_view name;
  ColorSource source;
  std::array<GdkRGBA, 4> variants;
};

// By name. Without those that depend on the color of the text they're drawn
// with: ${unfixed.join(', ')}.
inline constexpr std::array<AdwaitaThemeColor, ${colors.length}> kAdwaitaThemeColors{{
${colors.join('\n')}
}};

// ${PLACEHOLDER}'s opacity, in each variant.
inline constexpr std::array<float, 4> kAdwaitaPlaceholderOpacity{
    ${placeholderOpacity.join(', ')}};

// ${FOCUSED_LINK}'s outline, around the link's text, in each variant.
inline constexpr std::array<AdwaitaThemeOutline, 4> kAdwaitaFocusedLinkOutline{{
    ${focusedLinkOutline.join(',\n    ')}}};

// ${NORMAL_ICONS}' -gtk-icon-size, the same in each variant.
inline constexpr float kAdwaitaNormalIconSize = ${cppFloat(normalIconSize)};

} // namespace rngtk::adwaita::generated

// clang-format on
`;
}
