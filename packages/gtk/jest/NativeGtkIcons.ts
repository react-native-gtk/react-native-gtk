import type {Spec} from '../components/svg/NativeGtkIcons';

// The host takes icons, which Svg's mock doesn't draw, at the normal size of
// GTK's and libadwaita's themes.
export default {
  getConstants: () => ({normalIconSize: 16}),
  registerIcon: jest.fn(),
  addIconToTheme: jest.fn(),
} as Spec;
