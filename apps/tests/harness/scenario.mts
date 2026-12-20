// What a scenario runs, with which settings and input, and how its result is
// checked.
//
// Its steps run once the app's window has the keyboard focus and has drawn
// React's first views, one after the other:
// - an action of the automation tool's (input.mts makes them), which it sends as a
//   person's mouse, keyboard and finger, or a wait, for what takes time on
//   purpose, such as a long press. A gesture, as a person's, waits for the
//   app to settle (steps.mts);
// - `until <text>`, which waits for the app to log the text, after where the
//   last `until` found it;
// - `screenshot <name>` and `tree <name>`, checkpoints, which save the
//   window's screenshot or its accessibility tree, as assistive technologies
//   read it over AT-SPI, and compare it with references/<name>.png or .txt.
//   Once input has been sent, a checkpoint waits for the app to settle. A
//   name the scenario has already used must match what it saved then;
// - `desktop <name>`, a checkpoint of what the app shows on the desktop,
//   through the automation tool's portal: its notifications and the file dialog it
//   opened, as text, compared with references/<name>.desktop.txt;
// - `cursor <name>`, which checks, once the app has settled, that it shows
//   the cursor CSS names so under the pointer, as screenshots leave it out;
// - `clipboard <text>`, which checks, once the app has settled, that the app
//   copied the text, as another app pastes it from the desktop's clipboard;
// - `window <id>`, which sends the actions and takes the screenshots that
//   follow in the window the automation tool names so, `w2`, in its coordinates, or,
//   with `window main`, in the app's main window, as they start.
// The app then closes, as a person closes its windows, or as the session
// ends, or as its steps ended it, and must exit without errors but those the
// scenario expects.
import type {AccentColor, Action, WindowId} from '@react-native-gtk/automation';

import {resize} from './input.mts';
import {checkpointExtension} from './steps.mts';

export type Scenario = {
  name: string;
  screen: string;
  steps: Step[];
  // The desktop's text scaling, as GNOME's Large Text sets it (1.25).
  textScale?: number;
  // The desktop's interface font, a Pango font name, as GNOME Tweaks sets it.
  fontName?: string;
  // Runs with the desktop's animations on, which draw differently each run, so
  // the screen must end the same.
  animations?: true;
  // The desktop asks for reduced motion.
  reducedMotion?: true;
  // The desktop's color scheme.
  colorScheme?: 'light' | 'dark';
  // The desktop's accent color, one of GNOME's: blue unless given.
  accentColor?: AccentColor;
  // The desktop asks for more contrast, as GNOME's High Contrast does.
  highContrast?: true;
  // Scrollbars that stay beside the content, as with GNOME's Overlay
  // Scrollbars off, rather than overlay it and fade.
  overlayScrolling?: false;
  // The output's scale, as a HiDPI screen's: the app draws at it, and its
  // screenshots have two pixels for each of the coordinates its steps use.
  scale?: 2;
  // Runs the window at its own size, as on a desktop, with its title bar if
  // it has one, which its steps can resize (resize()), rather than full
  // screen.
  windowed?: true;
  // GTK draws no shadow around its windows, for screenshots the website
  // casts its own shadow under.
  windowShadows?: false;
  // Runs from Metro, as in development, with what React Native shows then.
  dev?: boolean;
  // Sends Metro's reload, as its terminal does, once the app runs, or once
  // the host logs this text, and expects the app to start again. Needs dev.
  metroReload?: true | string;
  // Starts the app as the desktop does an app with DBusActivatable: as a
  // D-Bus service, which the desktop's Activate call opens.
  dbusActivated?: boolean;
  // The files and URLs the app launches with: on its command line, or, with
  // dbusActivated, in the desktop's Open call in place of Activate. URIs, or
  // absolute paths.
  opened?: string[];
  // The person's languages, as LANGUAGE lists them, which GLib reads first.
  languages?: string;
  // Lays the app out right to left, as I18nManager.forceRTL had it do when it
  // ran before.
  rightToLeft?: true;
  // Runs without the desktop's portal on the session bus, as a desktop
  // without xdg-desktop-portal.
  portal?: false;
  // Ends the session, as at logout, through the desktop's portal, rather
  // than closing the app's windows as a person does.
  logout?: true;
  // Its steps end the app, as JavaScript closing its window does: the harness
  // waits for it to exit, rather than closing its windows.
  exits?: true;
  // Errors the scenario causes, which the host's log may report: text in
  // each line.
  expectedErrors?: string[];
  // What the host must log by its end, such as what a package does as the app
  // ends: text in a line.
  expectedLog?: string[];
  // What the screen draws differently each run whatever the desktop's
  // settings, as a spinner turns, which the comparison leaves out: rectangles,
  // as [x, y, width, height], in the coordinates steps use.
  moving?: [number, number, number, number][];
};

// A step: an action, or what the harness does itself.
export type Step =
  | Action
  | `until ${string}`
  | `screenshot ${string}`
  | `tree ${string}`
  | `cursor ${string}`
  | `clipboard ${string}`
  | `metro ${string}`
  | `desktop ${string}`
  | `window ${WindowId | 'main'}`
  | 'screenshot'
  | 'tree'
  | 'desktop';

// The references the scenario compares with, as files in references/.
export function referencesOf(scenario: Scenario): string[] {
  return scenario.steps.flatMap(step => {
    if (typeof step !== 'string') {
      return [];
    }
    const [kind, name] = step.split(' ');
    return kind === 'screenshot' || kind === 'tree' || kind === 'desktop'
      ? [`${name}.${checkpointExtension(kind)}`]
      : [];
  });
}

// What a screen's scenarios share: their settings, and `before`, the steps
// each starts with. `name` is the first part of their names, the screen's
// name in kebab case unless it says otherwise.
type ScreenSettings = Omit<Scenario, 'name' | 'screen' | 'steps'> & {
  name?: string;
  before?: Step[];
};

// How the website's windows are taken: at scale 2, in a window of its own,
// 800 by 600 unless a screen's `before` sizes it otherwise, with the corners
// and edge GTK draws, and no shadow, which the website casts itself.
export const WEBSITE_WINDOW: ScreenSettings = {
  scale: 2,
  windowed: true,
  windowShadows: false,
  before: resize(800, 600),
};

// A case of a screen: its steps, or its own settings with them.
type Case = Step[] | (Omit<ScreenSettings, 'name' | 'before'> & {steps: Step[]});

// The scenarios of `screen`, one for each case, named <name>-<case>, or
// <name> for the case ''. Each runs `before`, then its steps. A bare
// `screenshot` or `tree` checkpoint takes the scenario's name, and a case
// that checks nothing, with no checkpoint, `cursor` or `clipboard`, ends with
// `screenshot`. A case's expected errors add to
// the screen's.
export function screen(
  screen: string,
  {name: base, before = [], ...settings}: ScreenSettings,
  cases: Record<string, Case>,
): Scenario[] {
  const prefix = base ?? screen.replace(/(?<=[a-z0-9])(?=[A-Z])/g, '-').toLowerCase();
  return Object.entries(cases).map(([key, value]) => {
    const name = key === '' ? prefix : `${prefix}-${key}`;
    const {steps: caseSteps, ...caseSettings} = Array.isArray(value) ? {steps: value} : value;
    const steps = [...before, ...caseSteps].map((step): Step =>
      step === 'screenshot' || step === 'tree' || step === 'desktop' ? `${step} ${name}` : step,
    );
    if (
      !steps.some(
        step =>
          typeof step === 'string' && /^(screenshot|tree|desktop|cursor|clipboard) /.test(step),
      )
    ) {
      steps.push(`screenshot ${name}`);
    }
    const expectedErrors = [
      ...(settings.expectedErrors ?? []),
      ...(caseSettings.expectedErrors ?? []),
    ];
    return {
      ...settings,
      ...caseSettings,
      name,
      screen,
      steps,
      ...(expectedErrors.length > 0 ? {expectedErrors} : {}),
    };
  });
}
