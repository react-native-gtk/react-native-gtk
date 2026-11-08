/**
 * The desktop the apps run on: a headless Weston, with a seat a person's
 * mouse, keyboard and finger drive (weston-input/), one font, fixed GTK
 * settings, GTK's Vulkan renderer on Mesa's software driver and, if asked
 * for, an accessibility bus, so that what an app shows depends on neither the
 * machine's desktop nor its GPU.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/**
 * The desktop settings an app runs with.
 *
 * @typedef {{
 *   textScale: number,
 *   colorScheme: 'light' | 'dark',
 *   animations?: true,
 *   reducedMotion?: true,
 * }} DesktopSettings
 */

/**
 * A Weston to run, other than the system's, as one built for GNOME's Flatpak
 * SDK: its executable, and the environment it needs, such as where its
 * libraries and modules are (WESTON_MODULE_MAP).
 *
 * @typedef {{executable: string, env: Record<string, string>}} Weston
 */

/**
 * A Weston, with the socket of its module, which drives its seat.
 *
 * @typedef {{waylandDisplay: string, inputSocket: string}} Display
 */

/**
 * What the apps on one desktop run with: a Weston and a home of their own, as
 * the window's focus and the app's files are its own. `display` is the Weston
 * with the kiosk shell, which shows the window full screen; `windowedDisplay`,
 * if the desktop has one, the Weston with the desktop shell, where the window
 * takes its own size; `accessibilityBus`, if it has one, the address of its
 * accessibility bus. `settingsEnv` is the environment that gives an app some
 * desktop settings.
 *
 * @typedef {{
 *   env: Record<string, string>,
 *   display: Display,
 *   windowedDisplay?: Display,
 *   accessibilityBus?: string,
 *   settingsEnv: (settings: DesktopSettings) => Record<string, string>,
 * }} Desktop
 */

// The size of Weston's output, which the kiosk shell gives the window.
// Windowed, the desktop shell lets it take its own.
const SCREEN_WIDTH = 800;
const SCREEN_HEIGHT = 600;
// AT-SPI's registry, which keeps the apps on an accessibility bus.
const REGISTRY_DAEMON = '/usr/libexec/at-spi2-registryd';
// The only fonts the apps see, GNOME's interface and monospace fonts,
// whatever family text asks for: where the system's packages put them, as
// Fedora's do, or where GNOME's Flatpak runtime has them.
const FONT_DIR_CHOICES = [
  ['/usr/share/fonts/adwaita-sans-fonts', '/usr/share/fonts/adwaita-mono-fonts'],
  ['/usr/share/fonts/Adwaita'],
];

/**
 * Where Mesa's software Vulkan driver, lavapipe, registers itself: the
 * system's driver, or the one of the Flatpak runtime's graphics extension,
 * under its architecture's directory. Null without it.
 *
 * @returns {string | null}
 */
function findLavapipe() {
  let architectures = [];
  try {
    architectures = fs.readdirSync('/usr/lib');
  } catch {}
  const dirs = [
    '/usr/share/vulkan/icd.d',
    ...architectures.map(architecture =>
      path.join('/usr/lib', architecture, 'GL/default/vulkan/icd.d'),
    ),
  ];
  for (const dir of dirs.filter(dir => fs.existsSync(dir))) {
    const driver = fs.readdirSync(dir).find(file => /^lvp_icd\..*\.json$/.test(file));
    if (driver != null) {
      return path.join(dir, driver);
    }
  }
  return null;
}

/**
 * Starts `count` desktops, each a headless Weston with `inputModule`, the
 * driver's Weston module, and another with the desktop shell if `windowed`,
 * and an accessibility bus if `accessibility`, with `weston`, or the system's,
 * and writes the configuration
 * that makes the apps' rendering independent of the machine, which the
 * desktops share. Rejects, with what to install, if the machine lacks what
 * they need.
 *
 * @param {number} count
 * @param {{
 *   windowed: boolean,
 *   accessibility: boolean,
 *   inputModule: string,
 *   weston?: Weston,
 * }} options
 * @returns {Promise<{desktops: Desktop[], dispose: () => void}>}
 */
async function createDesktops(count, {windowed, accessibility, inputModule, weston}) {
  const westonExecutable = weston?.executable ?? 'weston';
  const westonEnv = {...process.env, ...weston?.env};
  const lavapipe = findLavapipe();
  const fontDirs = FONT_DIR_CHOICES.find(dirs => dirs.every(dir => fs.existsSync(dir)));
  const missing = [
    ...(childProcess.spawnSync(westonExecutable, ['--version'], {env: westonEnv}).status !== 0
      ? [`Weston (${westonExecutable})`]
      : []),
    ...(fontDirs == null ? ['the Adwaita Sans and Mono fonts'] : []),
    ...(lavapipe == null ? ["Mesa's software Vulkan driver"] : []),
  ];
  if (missing.length > 0 || fontDirs == null || lavapipe == null) {
    throw new Error(
      `The driver needs ${missing.join(', ')}. On Fedora: dnf install weston ` +
        'adwaita-sans-fonts adwaita-mono-fonts mesa-vulkan-drivers',
    );
  }
  if (!fs.existsSync(inputModule)) {
    throw new Error(
      "The driver's Weston module needs libweston: dnf install " +
        'libweston-devel, and build the host again.',
    );
  }
  if (
    accessibility &&
    (childProcess.spawnSync('dbus-daemon', ['--version']).error != null ||
      !fs.existsSync(REGISTRY_DAEMON))
  ) {
    throw new Error(
      "Accessibility trees need D-Bus's daemon and AT-SPI's registry: " +
        'dnf install dbus-daemon at-spi2-core',
    );
  }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-driver-'));
  /** @param {DesktopSettings} settings */
  const configDir = ({textScale, colorScheme, animations, reducedMotion}) => {
    const dir = path.join(
      directory,
      `config-${textScale}-${colorScheme}-${animations === true}-${reducedMotion === true}`,
    );
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(path.join(dir, 'gtk-4.0'), {recursive: true});
      fs.writeFileSync(
        path.join(dir, 'gtk-4.0/settings.ini'),
        [
          '[Settings]',
          'gtk-font-name=Adwaita Sans 11',
          // GTK scales text through the font resolution: 96 dots per inch,
          // in 1024ths, is no scaling.
          `gtk-xft-dpi=${Math.round(96 * 1024 * textScale)}`,
          `gtk-interface-color-scheme=${colorScheme}`,
          // The caret is then always drawn, rather than only at some times.
          'gtk-cursor-blink=false',
          `gtk-enable-animations=${animations === true}`,
          `gtk-interface-reduced-motion=${reducedMotion === true ? 'reduce' : 'no-preference'}`,
          '',
        ].join('\n'),
      );
    }
    return dir;
  };
  /** @param {DesktopSettings} settings */
  const settingsEnv = settings => ({
    XDG_CONFIG_HOME: configDir(settings),
    // libadwaita takes the desktop's color scheme from its portal or its
    // GSettings, not from GTK's settings, unless this says it.
    ADW_DEBUG_COLOR_SCHEME: settings.colorScheme === 'dark' ? 'prefer-dark' : 'default',
  });
  const fontsConfig = path.join(directory, 'fonts.conf');
  fs.writeFileSync(
    fontsConfig,
    [
      '<?xml version="1.0"?>',
      '<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">',
      '<fontconfig>',
      ...fontDirs.map(dir => `  <dir>${dir}</dir>`),
      `  <cachedir>${path.join(directory, 'fontconfig')}</cachedir>`,
      '</fontconfig>',
      '',
    ].join('\n'),
  );

  /** @type {childProcess.ChildProcess[]} */
  const daemons = [];
  const dispose = () => {
    for (const daemon of daemons) {
      daemon.kill();
    }
    fs.rmSync(directory, {recursive: true, force: true});
  };
  /**
   * @param {number} index
   * @returns {Promise<Desktop>}
   */
  const startDesktop = async index => {
    const home = path.join(directory, `desktop-${index}`);
    const runtimeDir = path.join(home, 'runtime');
    fs.mkdirSync(runtimeDir, {recursive: true, mode: 0o700});
    /**
     * Resolves to a Weston with `shell`.
     *
     * @param {'kiosk' | 'desktop'} shell
     * @returns {Promise<Display>}
     */
    const startWeston = async shell => {
      const socket = `wayland-rngtk-driver-${shell}`;
      const inputSocket = path.join(home, `input-${shell}.socket`);
      const log = path.join(home, `weston-${shell}.log`);
      const compositor = childProcess.spawn(
        westonExecutable,
        [
          '--backend=headless',
          '--renderer=pixman',
          `--shell=${shell}`,
          `--width=${SCREEN_WIDTH}`,
          `--height=${SCREEN_HEIGHT}`,
          `--socket=${socket}`,
          '--idle-time=0',
          `--log=${log}`,
          `--modules=${inputModule}`,
        ],
        {
          env: {
            ...westonEnv,
            XDG_RUNTIME_DIR: runtimeDir,
            RNGTK_INPUT_SOCKET: inputSocket,
          },
          stdio: 'ignore',
        },
      );
      daemons.push(compositor);
      const socketPath = path.join(runtimeDir, socket);
      const deadline = Date.now() + 10_000;
      while (!fs.existsSync(socketPath)) {
        if (compositor.exitCode != null || Date.now() > deadline) {
          throw new Error(`Weston did not start:\n${fs.readFileSync(log, 'utf8')}`);
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return {waylandDisplay: socket, inputSocket};
    };
    const display = await startWeston('kiosk');
    const windowedDisplay = windowed ? await startWeston('desktop') : undefined;
    const accessibilityBus = accessibility ? await startAccessibilityBus(home, daemons) : undefined;
    return {
      accessibilityBus,
      display,
      windowedDisplay,
      env: {
        PATH: process.env.PATH ?? '',
        // Where an app built in GNOME's Flatpak SDK finds the libraries the
        // SDK's extensions have, such as the compiler's.
        ...(process.env.LD_LIBRARY_PATH != null && {LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH}),
        HOME: home,
        LANG: 'C.UTF-8',
        XDG_RUNTIME_DIR: runtimeDir,
        ...settingsEnv({textScale: 1, colorScheme: 'light'}),
        WAYLAND_DISPLAY: display.waylandDisplay,
        GDK_BACKEND: 'wayland',
        // GTK's default renderer, on the software Vulkan driver, which draws
        // the same pixels on every machine, with a GPU or without.
        GSK_RENDERER: 'vulkan',
        VK_DRIVER_FILES: lavapipe,
        // Nor does GDK try OpenGL, which a headless Weston has no device
        // for, and Mesa would log so.
        GDK_DISABLE: 'gl',
        // Settings come from settings.ini alone: no desktop, portal or
        // accessibility bus, but for an app that saves accessibility trees
        // (captureEnv). GDK asks a Flatpak's portals otherwise.
        GSETTINGS_BACKEND: 'memory',
        GDK_DEBUG: 'no-portals',
        GTK_A11Y: 'none',
        // GTK warns when sizes are asked for while it allocates, which the
        // views must not do.
        GTK_DEBUG: 'geometry',
        FONTCONFIG_FILE: fontsConfig,
      },
      settingsEnv,
    };
  };
  // Every desktop has started or failed before any goes, so none starts a
  // daemon after the others are disposed of.
  const started = await Promise.allSettled(
    Array.from({length: count}, (_, index) => startDesktop(index)),
  );
  const failure = started.find(result => result.status === 'rejected');
  if (failure != null) {
    dispose();
    throw failure.reason;
  }
  return {
    desktops: started.map(result => /** @type {PromiseFulfilledResult<Desktop>} */ (result).value),
    dispose,
  };
}

/**
 * Starts a desktop's accessibility bus, in `home`, as at-spi-bus-launcher
 * starts the desktop's, with AT-SPI's registry on it, which the host
 * registers with. Adds the daemons to `daemons`. Resolves to its address.
 *
 * @param {string} home
 * @param {childProcess.ChildProcess[]} daemons
 * @returns {Promise<string>}
 */
async function startAccessibilityBus(home, daemons) {
  const socketPath = path.join(home, 'accessibility-bus');
  const address = `unix:path=${socketPath}`;
  const config = path.join(home, 'accessibility-bus.conf');
  fs.writeFileSync(
    config,
    [
      '<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN"',
      ' "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">',
      '<busconfig>',
      '  <type>accessibility</type>',
      `  <listen>${address}</listen>`,
      '  <auth>EXTERNAL</auth>',
      '  <policy context="default">',
      '    <allow send_destination="*"/>',
      '    <allow receive_type="method_call"/>',
      '    <allow receive_type="method_return"/>',
      '    <allow receive_type="error"/>',
      '    <allow receive_type="signal"/>',
      '    <allow own="*"/>',
      '  </policy>',
      '</busconfig>',
      '',
    ].join('\n'),
  );
  daemons.push(
    childProcess.spawn('dbus-daemon', ['--nofork', `--config-file=${config}`], {
      stdio: 'ignore',
    }),
  );
  const registry = () =>
    childProcess.spawnSync(
      'gdbus',
      [
        'call',
        `--address=${address}`,
        '--dest=org.freedesktop.DBus',
        '--object-path=/org/freedesktop/DBus',
        '--method=org.freedesktop.DBus.NameHasOwner',
        'org.a11y.atspi.Registry',
      ],
      {encoding: 'utf8'},
    ).stdout;
  const deadline = Date.now() + 10_000;
  let registryStarted = false;
  while (!registry().includes('true')) {
    if (Date.now() > deadline) {
      throw new Error('The accessibility bus or its registry did not start');
    }
    if (!registryStarted && fs.existsSync(socketPath)) {
      registryStarted = true;
      daemons.push(
        childProcess.spawn(REGISTRY_DAEMON, [], {
          env: {...process.env, AT_SPI_BUS_ADDRESS: address},
          stdio: 'ignore',
        }),
      );
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return address;
}

module.exports = {createDesktops};
