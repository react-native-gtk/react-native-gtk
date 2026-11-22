import type {Spec} from '../svg/NativeGtkIcons';

// The host takes icons, which Svg's mock doesn't draw.
export default {
  register: jest.fn(),
  addToTheme: jest.fn(),
} as Spec;
