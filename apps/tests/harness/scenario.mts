// What a scenario runs, with which settings and input, and how its result is
// checked.
export type Scenario = {
  name: string;
  screen: string;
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
  // Real input, a person's mouse, keyboard and finger over Wayland, as click,
  // drag, wheel and keys make it, with `wait <ms>` between, sent once the app runs. The app is captured when it
  // has settled after the last, so this needs no screenshotDelay.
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
  // With `accessibility`, adds the cursor under the pointer to the tree, which
  // needs `input` that puts the pointer somewhere.
  pointerCursor?: boolean;
  // What the screen draws differently each run whatever the desktop's
  // settings, as a spinner turns, which the comparison leaves out: rectangles,
  // as [x, y, width, height].
  moving?: [number, number, number, number][];
};
