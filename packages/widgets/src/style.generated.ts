// Generated from libadwaita 1.10.0's stylesheet, in GNOME 51's SDK, by
// scripts/generate-style.mts: don't edit it, run that.

// The typography style classes: font sizes and line heights as ratios, of the
// interface font and of the font's own size, as GTK's CSS percentages are.
export const typography = {
  "title-1": {
    "fontWeight": "800",
    "fontSize": 1.81
  },
  "title-2": {
    "fontWeight": "800",
    "fontSize": 1.36
  },
  "title-3": {
    "fontWeight": "700",
    "fontSize": 1.36
  },
  "title-4": {
    "fontWeight": "700",
    "fontSize": 1.18
  },
  "heading": {
    "fontWeight": "700"
  },
  "body": {
    "fontWeight": "400",
    "lineHeight": 1.4
  },
  "caption-heading": {
    "fontWeight": "700",
    "fontSize": 0.82
  },
  "caption": {
    "fontWeight": "400",
    "fontSize": 0.82,
    "lineHeight": 1.4
  },
  "document": {
    "lineHeight": 1.4
  },
  "monospace": {}
} as const;

// .numeric's font variant.
export const numericFontVariant = ["tabular-nums"] as const;

// .dimmed's opacity, libadwaita's --dim-opacity, which high contrast raises.
export const dimOpacity = {normal: 0.55, highContrast: 0.9} as const;

// .card's corner radius, in pixels, which clips what a card holds.
export const cardBorderRadius = 12;

// .normal-icons' -gtk-icon-size, in pixels: the size of an icon at GTK's
// normal size, which icons take without one of their own.
export const normalIconSize = 16;
