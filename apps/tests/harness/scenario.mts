// What a scenario runs, with which settings and input, and how its result is
// checked.
//
// Its steps run once the app's window has the keyboard focus and has drawn
// React's first views, one after the other:
// - a command of the tests' Weston module (input.mts makes them), which a
//   person's mouse, keyboard and finger send over Wayland;
// - `wait <ms>`, for what takes time, such as a long press;
// - `until <text>`, which waits for the app to log the text, after where the
//   last `until` found it;
// - `screenshot <name>` and `tree <name>`, checkpoints, which save the
//   window's screenshot or its accessibility tree, as assistive technologies
//   read it over AT-SPI, and compare it with references/<name>.png or .txt.
//   Once input has been sent, a checkpoint waits for the app to settle. A
//   name the scenario has already used must match what it saved then.
// The app then closes.
export type Scenario = {
  name: string;
  screen: string;
  steps?: string[];
  // The host's development aids, for a scenario without steps or input, which
  // the host saves the screenshot of on its own, once it has settled.
  type?: string;
  hover?: string;
  click?: string;
  // Focus moves: next, previous, activate or escape.
  focus?: string;
  screenshotDelay?: number;
  // The desktop's text scaling, as GNOME's Large Text sets it (1.25).
  textScale?: number;
  // Runs with the desktop's animations on, which draw differently each run, so
  // the screen must end the same.
  animations?: true;
  // The desktop asks for reduced motion.
  reducedMotion?: true;
  // The desktop's color scheme.
  colorScheme?: 'light' | 'dark';
  // Runs the window at its own size, under Weston's desktop shell, rather
  // than full screen, as the kiosk shell shows it, with its title bar.
  windowed?: true;
  // Resizes the window to these sizes, one after the other, before any
  // input: <width>,<height>[;...] (RNGTK_RESIZE). Needs windowed.
  resize?: string;
  // The app whose screen it runs: this one, or the Adwaita tests' app.
  app?: 'adwaita';
  // Runs from Metro, as in development, with what React Native shows then.
  dev?: boolean;
  // Sends Metro's reload, as its terminal does, once the app runs, or once
  // the host logs this text, and expects the app to start again. Needs dev.
  metroReload?: true | string;
  // Starts the app as the desktop does an app with DBusActivatable: as a
  // D-Bus service, which a session bus's Activate call opens.
  dbusActivated?: boolean;
  // The person's languages, as LANGUAGE lists them, which GLib reads first.
  languages?: string;
  // Steps without their checkpoints: a screenshot named as the scenario, and
  // its tree with `accessibility`, follow them.
  input?: string[];
  // Errors the scenario causes, which the host's log may report: text in
  // each line.
  expectedErrors?: string[];
  // What the host must log by its end, such as what a package does as the app
  // ends: text in a line.
  expectedLog?: string[];
  // Also saves the accessibility tree, as assistive technologies read it
  // over AT-SPI, with what the app announced, and compares it with its
  // reference, references/<name>.txt.
  accessibility?: boolean;
  // What the screen draws differently each run whatever the desktop's
  // settings, as a spinner turns, which the comparison leaves out: rectangles,
  // as [x, y, width, height].
  moving?: [number, number, number, number][];
};

// The scenario's steps: its own, or its input followed by its checkpoints,
// or null for one the host's development aids drive.
export function stepsOf(scenario: Scenario): string[] | null {
  if (scenario.steps != null) {
    return scenario.steps;
  }
  if (scenario.input == null) {
    return null;
  }
  return [
    ...scenario.input,
    `screenshot ${scenario.name}`,
    ...(scenario.accessibility === true ? [`tree ${scenario.name}`] : []),
  ];
}

// The references the scenario compares with, as files in references/.
export function referencesOf(scenario: Scenario): string[] {
  const steps = stepsOf(scenario);
  if (steps == null) {
    return [
      `${scenario.name}.png`,
      ...(scenario.accessibility === true ? [`${scenario.name}.txt`] : []),
    ];
  }
  return steps.flatMap(step => {
    const [kind, name] = step.split(' ');
    return kind === 'screenshot' ? [`${name}.png`] : kind === 'tree' ? [`${name}.txt`] : [];
  });
}

// What a screen's scenarios share: their settings, and `before`, the steps
// each starts with. `name` is the first part of their names, the screen's
// name in kebab case unless it says otherwise.
type ScreenSettings = Omit<
  Scenario,
  | 'name'
  | 'screen'
  | 'steps'
  | 'input'
  | 'accessibility'
  | 'type'
  | 'hover'
  | 'click'
  | 'focus'
  | 'screenshotDelay'
> & {name?: string; before?: string[]};

// A case of a screen: its steps, or its own settings with them.
type Case = string[] | (Omit<ScreenSettings, 'name' | 'before'> & {steps: string[]});

// The scenarios of `screen`, one for each case, named <name>-<case>, or
// <name> for the case ''. Each runs `before`, then its steps. A bare
// `screenshot` or `tree` checkpoint takes the scenario's name, and a case
// with no checkpoint ends with `screenshot`. A case's expected errors add to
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
    const steps = [...before, ...caseSteps].map(step =>
      step === 'screenshot' || step === 'tree' ? `${step} ${name}` : step,
    );
    if (!steps.some(step => /^(screenshot|tree) /.test(step))) {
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
