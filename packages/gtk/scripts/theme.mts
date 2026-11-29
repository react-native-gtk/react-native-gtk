/**
 * GTK's own theme, as the host draws with it without libadwaita:
 * host/src/components/GtkTheme.generated.h, from the stylesheets GTK ships, in
 * the GNOME SDK the platform targets. generate-theme.mts writes it, and
 * test/theme.test.mts checks it is current.
 */

import path from 'node:path';

import {
  Stylesheet,
  VARIANTS,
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
  '../host/src/components/GtkTheme.generated.h',
);

// GTK's own theme's stylesheet for each variant, in VARIANTS' order, as its
// gtk.css imports them by media query.
const STYLESHEETS = ['Default-light', 'Default-dark', 'Default-hc', 'Default-hc-dark'];

// PlatformColor's names, libadwaita's variables, that GTK's own theme has
// under other names: its @define-color names.
const COLORS: Record<string, string> = {
  'accent-bg-color': 'theme_selected_bg_color',
  'accent-color': 'theme_selected_bg_color',
  'accent-fg-color': 'theme_selected_fg_color',
  'error-color': 'error_color',
  'success-color': 'success_color',
  'view-bg-color': 'theme_base_color',
  'view-fg-color': 'theme_text_color',
  'warning-color': 'warning_color',
  'window-bg-color': 'theme_bg_color',
  'window-fg-color': 'theme_fg_color',
};

// What GTK dims an entry's placeholder with.
const PLACEHOLDER = 'entry > text > placeholder';
// The class of an image at GTK's normal icon size.
const NORMAL_ICONS = '.normal-icons';
// A link in a label, with the keyboard's focus.
const LINK = 'link';
const FOCUSED_LINK = 'link:focus:focus-visible';

// The generated file's text.
export function generateTheme(): string {
  const stylesheets = STYLESHEETS.map(
    name =>
      new Stylesheet(
        `GTK's ${name}.css`,
        sdkResource('libgtk-4.so.1', `/org/gtk/libgtk/theme/Default/${name}.css`),
      ),
  );
  const version = sdkVersion('gtk4');

  // In the order C++ compares them.
  const colors = Object.entries(COLORS)
    .sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0))
    .map(([name, gtkName]) => {
      const values = VARIANTS.map((variant, index) => {
        const color = stylesheets[index].color(`@${gtkName}`, variant);
        if (color?.kind !== 'fixed') {
          throw new Error(`GTK's @${gtkName} has no fixed color (${variantName(variant)}).`);
        }
        return cppRGBA(color.rgba);
      });
      return `    {"${name}", {{${values.join(', ')}}}},`;
    });
  const placeholderOpacity = VARIANTS.map((variant, index) =>
    cppFloat(ratio(stylesheets[index].value(PLACEHOLDER, 'opacity', variant))),
  );
  const focusedLinkOutline = VARIANTS.map((variant, index) => {
    const stylesheet = stylesheets[index];
    if (stylesheet.declarations(LINK, variant).has('border-radius')) {
      throw new Error(`GTK's ${LINK} has a border-radius, which its outline follows.`);
    }
    const color = stylesheet.color(
      stylesheet.value(FOCUSED_LINK, 'outline-color', variant),
      variant,
    );
    if (color?.kind !== 'fixed') {
      throw new Error(
        `GTK's ${FOCUSED_LINK} has no fixed outline-color (${variantName(variant)}).`,
      );
    }
    const width = pixels(stylesheet.value(FOCUSED_LINK, 'outline-width', variant));
    const offset = pixels(stylesheet.value(FOCUSED_LINK, 'outline-offset', variant));
    return `{${cppRGBA(color.rgba)}, ${cppFloat(width)}, ${cppFloat(offset)}}`;
  });
  const normalIconSize = sameInEach(
    variant =>
      pixels(stylesheets[VARIANTS.indexOf(variant)].value(NORMAL_ICONS, '-gtk-icon-size', variant)),
    `GTK's ${NORMAL_ICONS}`,
  );

  return `// Generated from GTK ${version}'s stylesheets, in ${sdkName()}, by
// packages/gtk/scripts/generate-theme.mts: don't edit it, run that.

#pragma once

// clang-format off

#include <gdk/gdk.h>

#include <array>
#include <string_view>

namespace rngtk::generated {

// An outline: its color, its width, and how far out from the box it starts,
// inside it for less than zero.
struct GtkThemeOutline {
  GdkRGBA color;
  float width;
  float offset;
};

// A color GTK's own theme has, by PlatformColor's name, in each variant, in
// ThemeVariant::index's order.
struct GtkThemeColor {
  std::string_view name;
  std::array<GdkRGBA, 4> variants;
};

// By name.
inline constexpr std::array<GtkThemeColor, ${colors.length}> kGtkThemeColors{{
${colors.join('\n')}
}};

// ${PLACEHOLDER}'s opacity, in each variant.
inline constexpr std::array<float, 4> kGtkPlaceholderOpacity{
    ${placeholderOpacity.join(', ')}};

// ${FOCUSED_LINK}'s outline, around the link's text, in each variant.
inline constexpr std::array<GtkThemeOutline, 4> kGtkFocusedLinkOutline{{
    ${focusedLinkOutline.join(',\n    ')}}};

// ${NORMAL_ICONS}' -gtk-icon-size, the same in each variant.
inline constexpr float kGtkNormalIconSize = ${cppFloat(normalIconSize)};

} // namespace rngtk::generated

// clang-format on
`;
}
