import type {Spec} from '../src/NativeGtkIcons';

// The package takes icons, which Svg's mock doesn't draw.
export default {
  registerIcon: jest.fn(),
  addIconToTheme: jest.fn(),
} as Spec;
