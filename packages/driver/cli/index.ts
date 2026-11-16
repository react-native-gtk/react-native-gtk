/**
 * Runs React Native GTK apps on a headless desktop of their own, and drives
 * them with a person's mouse, keyboard and finger: through the driver's
 * protocol (client.ts), as the screenshot tests do, or a command at a time,
 * as agents do (cli.ts), on a session's socket (session.ts).
 */

export {Driver, DriverError} from './client.ts';
export {type Context, run as runCommand} from './cli.ts';
export {PREBUILT_PACKAGE, driverExecutable, prebuiltDriver} from './executable.ts';
export {fileChooserText} from './file-chooser.ts';
export {notificationsText} from './notifications.ts';
export {sessionDir} from './session.ts';
export type * from '../protocol.ts';
