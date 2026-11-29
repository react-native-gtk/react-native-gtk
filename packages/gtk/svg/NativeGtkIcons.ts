import {type TurboModule, TurboModuleRegistry} from 'react-native';

// The host's GtkIconsModule.
export interface Spec extends TurboModule {
  getConstants(): {
    // The size of an icon at the theme's normal size, its .normal-icons'.
    normalIconSize: number;
  };
  // Gives the host an icon, as a compiled GResource in base64, once for each
  // name, so that Svg's `icon` shows it.
  register(name: string, resource: string): void;
  // And has the icon theme find it, for what takes only an icon's name.
  addToTheme(name: string, resource: string): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('GtkIcons');
