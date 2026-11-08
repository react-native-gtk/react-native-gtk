// The desktop the apps run on: a headless Weston for each worker, with one
// font, fixed GTK settings, GTK's Vulkan renderer on Mesa's software driver
// and, for the accessibility scenarios, an accessibility bus, so that
// screenshots depend on neither the machine's desktop nor its GPU.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {fail} from './process.mts';

// The desktop settings a scenario runs with.
type DesktopSettings = {
  textScale: number;
  colorScheme: 'light' | 'dark';
  animations?: true;
  reducedMotion?: true;
};

// What one worker's hosts run with: a Weston and a home of its own, as the
// window's focus and the host's files are its own.
export type Environment = {
  env: Record<string, string>;
  // The worker's Weston with the desktop shell, for windowed scenarios, if
  // it has one.
  windowedDisplay?: string;
  // The worker's Weston with a mouse, a keyboard and a touchscreen, for
  // scenarios with input, and the socket that drives them, if it has one.
  inputDisplay?: string;
  inputSocket?: string;
  // The address of the worker's accessibility bus, if it has one.
  accessibilityBus?: string;
  // GTK's configuration directory for some desktop settings.
  configDir(settings: DesktopSettings): string;
};

type Environments = {
  workers: Environment[];
  dispose(): void;
};

// The size of Weston's output, which the kiosk shell gives the window.
// Windowed, the desktop shell lets it take its own.
const SCREEN_WIDTH = 800;
const SCREEN_HEIGHT = 600;
// AT-SPI's registry, which keeps the apps on an accessibility bus.
const REGISTRY_DAEMON = '/usr/libexec/at-spi2-registryd';
// The only fonts the host sees, GNOME's interface and monospace fonts,
// whatever family text asks for.
const FONT_DIRS = ['/usr/share/fonts/adwaita-sans-fonts', '/usr/share/fonts/adwaita-mono-fonts'];
// Where Mesa's software Vulkan driver, lavapipe, registers itself.
const VULKAN_DRIVERS_DIR = '/usr/share/vulkan/icd.d';

// Starts a headless Weston for each of `count` workers, with another with
// the desktop shell if `windowed`, and an accessibility bus if
// `accessibility`, and writes the configuration that
// makes the host's rendering independent of the machine, which the workers
// share.
export async function createEnvironments(
  count: number,
  windowed: boolean,
  accessibility: boolean,
  inputModule: string | null,
): Promise<Environments> {
  const lavapipe = fs.existsSync(VULKAN_DRIVERS_DIR)
    ? fs.readdirSync(VULKAN_DRIVERS_DIR).find(file => /^lvp_icd\..*\.json$/.test(file))
    : null;
  if (
    childProcess.spawnSync('weston', ['--version']).error != null ||
    !FONT_DIRS.every(dir => fs.existsSync(dir)) ||
    lavapipe == null
  ) {
    fail(
      "The tests need Weston, the Adwaita Sans and Mono fonts and Mesa's " +
        'Vulkan drivers: dnf install weston adwaita-sans-fonts adwaita-mono-fonts ' +
        'mesa-vulkan-drivers',
    );
  }
  if (inputModule != null && !fs.existsSync(inputModule)) {
    fail(
      'The scenarios with real input need libweston: dnf install ' +
        'libweston-devel, and build the host again.',
    );
  }
  if (
    accessibility &&
    (childProcess.spawnSync('dbus-daemon', ['--version']).error != null ||
      !fs.existsSync(REGISTRY_DAEMON))
  ) {
    fail(
      "The accessibility tests need D-Bus's daemon and AT-SPI's registry: " +
        'dnf install dbus-daemon at-spi2-core',
    );
  }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-tests-'));
  const configDir = ({
    textScale,
    colorScheme,
    animations,
    reducedMotion,
  }: DesktopSettings): string => {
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
  const fontsConfig = path.join(directory, 'fonts.conf');
  fs.writeFileSync(
    fontsConfig,
    [
      '<?xml version="1.0"?>',
      '<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">',
      '<fontconfig>',
      ...FONT_DIRS.map(dir => `  <dir>${dir}</dir>`),
      `  <cachedir>${path.join(directory, 'fontconfig')}</cachedir>`,
      '</fontconfig>',
      '',
    ].join('\n'),
  );

  const daemons: childProcess.ChildProcess[] = [];
  const dispose = () => {
    for (const daemon of daemons) {
      daemon.kill();
    }
    fs.rmSync(directory, {recursive: true, force: true});
  };
  const startWorker = async (index: number): Promise<Environment> => {
    const home = path.join(directory, `worker-${index}`);
    const runtimeDir = path.join(home, 'runtime');
    fs.mkdirSync(runtimeDir, {recursive: true, mode: 0o700});
    // Resolves to the Wayland display of a Weston with `shell`.
    const inputSocket = path.join(home, 'input.socket');
    const startWeston = async (shell: 'kiosk' | 'desktop', module?: string) => {
      const name = module != null ? 'input' : shell;
      const socket = `wayland-rngtk-tests-${name}`;
      const log = path.join(home, `weston-${name}.log`);
      const weston = childProcess.spawn(
        'weston',
        [
          '--backend=headless',
          '--renderer=pixman',
          `--shell=${shell}`,
          `--width=${SCREEN_WIDTH}`,
          `--height=${SCREEN_HEIGHT}`,
          `--socket=${socket}`,
          '--idle-time=0',
          `--log=${log}`,
          ...(module != null ? [`--modules=${module}`] : []),
        ],
        {
          env: {
            ...process.env,
            XDG_RUNTIME_DIR: runtimeDir,
            RNGTK_INPUT_SOCKET: inputSocket,
          },
          stdio: 'ignore',
        },
      );
      daemons.push(weston);
      const socketPath = path.join(runtimeDir, socket);
      const deadline = Date.now() + 10_000;
      while (!fs.existsSync(socketPath)) {
        if (weston.exitCode != null || Date.now() > deadline) {
          const output = fs.readFileSync(log, 'utf8');
          dispose();
          fail(`Weston did not start:\n${output}`);
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return socket;
    };
    const socket = await startWeston('kiosk');
    const windowedDisplay = windowed ? await startWeston('desktop') : undefined;
    const inputDisplay = inputModule != null ? await startWeston('kiosk', inputModule) : undefined;
    const accessibilityBus = accessibility ? await startAccessibilityBus(home, daemons) : undefined;
    return {
      accessibilityBus,
      windowedDisplay,
      inputDisplay,
      inputSocket: inputModule != null ? inputSocket : undefined,
      env: {
        PATH: process.env.PATH ?? '',
        HOME: home,
        LANG: 'C.UTF-8',
        XDG_RUNTIME_DIR: runtimeDir,
        XDG_CONFIG_HOME: configDir({textScale: 1, colorScheme: 'light'}),
        WAYLAND_DISPLAY: socket,
        GDK_BACKEND: 'wayland',
        // GTK's default renderer, on the software Vulkan driver, which draws
        // the same pixels on every machine, with a GPU or without.
        GSK_RENDERER: 'vulkan',
        VK_DRIVER_FILES: path.join(VULKAN_DRIVERS_DIR, lavapipe),
        // Settings come from settings.ini alone: no desktop, portal or
        // accessibility bus, but for the accessibility scenarios.
        GSETTINGS_BACKEND: 'memory',
        GTK_A11Y: 'none',
        // GTK warns when sizes are asked for while it allocates, which the
        // views must not do.
        GTK_DEBUG: 'geometry',
        FONTCONFIG_FILE: fontsConfig,
      },
      configDir,
    };
  };
  return {
    workers: await Promise.all(Array.from({length: count}, (_, index) => startWorker(index))),
    dispose,
  };
}

// Starts a worker's accessibility bus, in `home`, as at-spi-bus-launcher
// starts the desktop's, with AT-SPI's registry on it, which the host
// registers with. Adds the daemons to `daemons`. Resolves to its address.
async function startAccessibilityBus(
  home: string,
  daemons: childProcess.ChildProcess[],
): Promise<string> {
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
      fail('The accessibility bus or its registry did not start');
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
