import type {Spec} from '../svg/NativeGtkIcons';

// The host takes icons, which Svg's mock doesn't draw, at the normal size of
// GTK's and libadwaita's themes.
export default {
  getConstants: () => ({normalIconSize: 16}),
  register: jest.fn(),
  addToTheme: jest.fn(),
} as Spec;
