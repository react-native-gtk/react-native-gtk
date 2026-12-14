/**
 * Runs React Native GTK apps on a headless desktop of their own, and drives
 * them with a person's mouse, keyboard and finger: through the automation tool's
 * protocol (client.ts), as the screenshot tests do, or a command at a time,
 * as agents do (cli.ts), on a session's socket (session.ts); and measures its
 * frames from the marks GTK makes in it (frames.ts).
 */

export {Automation, AutomationError} from './client.ts';
export {type Context, run as runCommand} from './cli.ts';
export {
  PREBUILT_PACKAGE,
  automationExecutable,
  prebuiltAutomation,
  repositoryAutomation,
} from './executable.ts';
export {desktopText} from './desktop.ts';
export {type Frame, frames} from './frames.ts';
export {projectSession, recordingsDir, sessionDir} from './session.ts';
export type * from '../protocol.ts';
