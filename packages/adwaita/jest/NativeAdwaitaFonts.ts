import type {Spec} from '../src/NativeAdwaitaFonts';

// Points, in pixels.
const pt = (points: number) => (points * 96) / 72;

// GNOME's default fonts, which a desktop's settings change.
export default {
  getConstants: () => ({
    interfaceFontSize: pt(11),
    documentFontFamily: 'Adwaita Sans',
    documentFontSize: pt(11),
    monospaceFontFamily: 'Adwaita Mono',
    monospaceFontSize: pt(11),
  }),
} as Spec;
