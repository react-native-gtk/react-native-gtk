import {type TurboModule, TurboModuleRegistry} from 'react-native';

// The desktop's fonts, as libadwaita's stylesheet sets them, for Text's
// variants. Sizes are in pixels before the font scale, which React Native
// applies, as it does to fontSize.
export type Fonts = {
  // The interface font's size. Its family is what text without a fontFamily
  // has.
  interfaceFontSize: number;
  // The document font, for long-form text (.document).
  documentFontFamily: string;
  documentFontSize: number;
  // The monospace font (.monospace).
  monospaceFontFamily: string;
  monospaceFontSize: number;
};

export interface Spec extends TurboModule {
  readonly getConstants: () => Fonts;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AdwaitaFonts');
