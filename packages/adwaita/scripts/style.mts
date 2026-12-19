/**
 * The package's generated style, from libadwaita's stylesheet, as the library
 * ships it in the GNOME SDK the platform targets: src/style.generated.ts, the
 * values its JavaScript takes. generate-style.mts writes it, and
 * test/style.test.mts checks it is current.
 */

import path from 'node:path';

import {
  Stylesheet,
  VARIANTS,
  type Variant,
  pixels,
  ratio,
  sdkName,
  sdkResource,
  sdkVersion,
  variantName,
} from '../../gtk/scripts/stylesheet.mts';

export const STYLE_FILE = path.resolve(import.meta.dirname, '../src/style.generated.ts');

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
