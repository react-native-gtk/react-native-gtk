/**
 * Runs React Native GTK apps on a headless desktop of their own (desktop.ts),
 * drives them with a person's mouse, keyboard and finger (input.ts), and takes
 * what they show: screenshots and accessibility trees (app.ts, accessibility.ts), for tests, and
 * a command at a time, for agents (cli.ts, session.ts).
 */

export {AccessibilityReader} from './accessibility.ts';
export {
  type AppResult,
  type CheckpointKind,
  App,
  LogWatcher,
  drivenEnv,
  killApp,
  runApp,
} from './app.ts';
export {type Context, run as runCommand} from './cli.ts';
export {
  type Desktop,
  type DesktopOptions,
  type DesktopSettings,
  type Display,
  type ScreenSize,
  type Weston,
  createDesktops,
} from './desktop.ts';
export {
  FOCUS_MOVED,
  InputClient,
  chord,
  click,
  drag,
  keys,
  longPress,
  resize,
  rightClick,
  tap,
  text,
  wheel,
} from './input.ts';
export {sessionDir} from './session.ts';
