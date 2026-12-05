import {type TurboModule, TurboModuleRegistry} from 'react-native';

export type Constants = {
  // The size of an icon at the theme's normal size, its .normal-icons'.
  normalIconSize: number;
};

// The host's GtkIconsModule.
export interface Spec extends TurboModule {
  getConstants(): Constants;
  // Gives the host an icon, as a compiled GResource in base64, once for each
  // name, so that Svg's `icon` shows it.
  registerIcon(name: string, resource: string): void;
  // And has the icon theme find it, for what takes only an icon's name.
  addIconToTheme(name: string, resource: string): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('GtkIcons');
