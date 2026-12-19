import {type TurboModule, TurboModuleRegistry} from 'react-native';

// The package's GtkIconsModule.
export interface Spec extends TurboModule {
  // Registers an icon, as a compiled GResource in base64, once for each name,
  // so that Svg's `icon` shows it.
  registerIcon(name: string, resource: string): void;
  // And has the icon theme find it, for what takes only an icon's name.
  addIconToTheme(name: string, resource: string): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('GtkIcons');
