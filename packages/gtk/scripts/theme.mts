/**
 * The host's theme: host/src/components/Theme.generated.h, the colors,
 * placeholder opacity, focused link outline and icon size the host draws
 * with, from libadwaita's stylesheet, as the library ships it in the GNOME SDK
 * the platform targets. generate-theme.mts writes it, and
 * test/theme.test.mts checks it is current.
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
} from './stylesheet.mts';

export const THEME_FILE = path.resolve(
  import.meta.dirname,
  '../host/src/components/Theme.generated.h',
);

// A value that must be the same in each of `variants`.
function same<T>(variants: Variant[], read: (variant: Variant) => T, what: string): T {
  const values = variants.map(read);
  for (const [index, value] of values.entries()) {
    if (JSON.stringify(value) !== JSON.stringify(values[0])) {
      throw new Error(
        `${what} is ${JSON.stringify(values[0])} ${variantName(variants[0])}, but ` +
          `${JSON.stringify(value)} ${variantName(variants[index])}: the generated theme ` +
          'needs to tell them apart.',
      );
    }
  }
  return values[0];
}

const readStylesheet = () => ({
  stylesheet: new Stylesheet(
    "libadwaita's stylesheet",
    sdkResource('libadwaita-1.so.0', '/org/gnome/Adwaita/styles/gtk.css'),
  ),
  version: sdkVersion('libadwaita-1'),
});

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

// How the host gets a color, as Theme.generated.h's ColorSource.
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
// packages/gtk/scripts/generate-theme.mts: don't edit it, run that.

#pragma once

// clang-format off

#include <gdk/gdk.h>

#include <array>
#include <string_view>

namespace rngtk::generated {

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
struct ThemeOutline {
  std::string_view color;
  float opacity;
  float width;
  float offset;
};

// A color libadwaita's stylesheet has, by its variable's name without its
// dashes, PlatformColor's, in each variant, in ThemeVariant::index's order.
struct ThemeColor {
  std::string_view name;
  ColorSource source;
  std::array<GdkRGBA, 4> variants;
};

// By name. Without those that depend on the color of the text they're drawn
// with: ${unfixed.join(', ')}.
inline constexpr std::array<ThemeColor, ${colors.length}> kThemeColors{{
${colors.join('\n')}
}};

// ${PLACEHOLDER}'s opacity, in each variant.
inline constexpr std::array<float, 4> kPlaceholderOpacity{
    ${placeholderOpacity.join(', ')}};

// ${FOCUSED_LINK}'s outline, around the link's text, in each variant.
inline constexpr std::array<ThemeOutline, 4> kFocusedLinkOutline{{
    ${focusedLinkOutline.join(',\n    ')}}};

// ${NORMAL_ICONS}' -gtk-icon-size, the same in each variant.
inline constexpr float kNormalIconSize = ${cppFloat(normalIconSize)};

} // namespace rngtk::generated

// clang-format on
`;
}
