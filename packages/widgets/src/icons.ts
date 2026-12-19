import NativeIcons from './NativeIcons';

// Registers an icon, as a compiled GResource in base64, so that Svg's `icon`
// shows it.
export function registerIcon(name: string, resource: string) {
  NativeIcons.registerIcon(name, resource);
}

// And has the icon theme find it, for what takes only an icon's name, such as a
// tab.
export function addIconToTheme(name: string, resource: string) {
  NativeIcons.addIconToTheme(name, resource);
}

// The size of an icon at the theme's normal size, which icons take without one
// of their own.
export {normalIconSize} from './style.generated';
