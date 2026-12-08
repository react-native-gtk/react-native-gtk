/**
 * Measures a release build: startup, memory, the time to mount many views, idle
 * CPU and scrolling a long list, each in a new process, on the automation tool's
 * headless desktop (@react-native-gtk/automation).
 * The benchmarks' Adwaita app (adwaita/) mounts and resizes a settings page,
 * with libadwaita's widgets and in plain views, which says what GTK's and React
 * Native's layouts agreeing costs.
 *
 * Usage: node apps/benchmarks/run.mts [--build=DIR] [--runs=N] [--only=TEXT]
 *        [--scroll=MS] [--renderer=NAME]
 *
 * --build     The release build (default: build/release at the repository root).
 * --runs      How many times to run each scenario; the median is shown (default 3).
 * --only      Runs the scenarios whose names have this in them.
 * --scroll    How long to scroll the long list, in milliseconds (default 5000).
 * --resize    How long to resize the window, in milliseconds (default 5000).
 * --renderer  GSK_RENDERER (default: vulkan, on Mesa's software driver, as the
 *             screenshot tests). Headless, so frame times are not a GPU's or a
 *             real display's: only --session's say what a person sees.
 * --session   Opens the windows on your desktop, with its GPU and GTK's own
 *             choice of renderer, rather than on the automation tool's headless
 *             desktop. Keep them visible: a compositor doesn't draw hidden
 *             windows.
 */

import childProcess from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {Automation, repositoryAutomation} from '@react-native-gtk/automation';

const option = (name: string, fallback: string) =>
  process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;

type Scenario = {
  name: string;
  // The app it runs in: this one, or the Adwaita one.
  app?: 'adwaita';
  kind:
    | 'empty'
    | 'views'
    | 'text'
    | 'icons'
    | 'list'
    | 'imageList'
    | 'settingsWidgets'
    | 'settingsViews';
  count: number;
  // What it does once mounted, for how long, recording each frame: the app
  // scrolls, or resizes its window on each frame, in a window of its own size
  // rather than full screen.
  scrollMs?: number;
  resizeMs?: number;
};

const LONG_SCROLL_MS = Number(option('scroll', '5000'));
const RESIZE_MS = Number(option('resize', '5000'));

const ALL_SCENARIOS: Scenario[] = [
  {name: 'empty', kind: 'empty', count: 0},
  {name: '1,000 views', kind: 'views', count: 1000},
  {name: '5,000 views', kind: 'views', count: 5000},
  {name: '1,000 texts', kind: 'text', count: 1000},
  {name: '5,000 texts', kind: 'text', count: 5000},
  {name: '1,000 icons', kind: 'icons', count: 1000},
  {name: '5,000 icons', kind: 'icons', count: 5000},
  {name: 'list of 10,000 rows', kind: 'list', count: 10000, scrollMs: LONG_SCROLL_MS},
  {
    name: 'list of 10,000 rows with images',
    kind: 'imageList',
    count: 10000,
    scrollMs: LONG_SCROLL_MS,
  },
  {name: 'settings of 50 rows, libadwaita', app: 'adwaita', kind: 'settingsWidgets', count: 50},
  {name: 'settings of 50 rows, plain views', app: 'adwaita', kind: 'settingsViews', count: 50},
  {name: 'settings of 500 rows, libadwaita', app: 'adwaita', kind: 'settingsWidgets', count: 500},
  {name: 'settings of 500 rows, plain views', app: 'adwaita', kind: 'settingsViews', count: 500},
  {
    name: 'resizing settings of 50 rows, libadwaita',
    app: 'adwaita',
    kind: 'settingsWidgets',
    count: 50,
    resizeMs: RESIZE_MS,
  },
  {
    name: 'resizing settings of 50 rows, plain views',
    app: 'adwaita',
    kind: 'settingsViews',
    count: 50,
    resizeMs: RESIZE_MS,
  },
];

const only = option('only', '');
const SCENARIOS = ALL_SCENARIOS.filter(scenario => only === '' || scenario.name.includes(only));

const PORT = 48090;
const IDLE_MS = 5000;
const SETTLE_MS = 1000;
const QUIET_MS = 100;
const ROOT = path.resolve(import.meta.dirname, '../..');
const TICK_MS = 1000 / 100; // USER_HZ.
const AVATAR = fs.readFileSync(path.join(ROOT, 'apps/tests/assets/photo.jpg'));

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function memoryMb(pid: number) {
  const read = (file: string, key: string) =>
    Number(
      fs
        .readFileSync(`/proc/${pid}/${file}`, 'utf8')
        .match(new RegExp(`^${key}:\\s+(\\d+)`, 'm'))?.[1],
    ) / 1024;
  return read('smaps_rollup', 'Pss');
}

// CPU time so far, in milliseconds, by thread name.
function threadCpu(pid: number) {
  const threads: Record<string, number> = {};
  for (const task of fs.readdirSync(`/proc/${pid}/task`)) {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/task/${task}/stat`, 'utf8');
      const name = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      const cpu = (Number(fields[11]) + Number(fields[12])) * TICK_MS;
      threads[name] = (threads[name] ?? 0) + cpu;
    } catch {
      // The thread has ended.
    }
  }
  return threads;
}

const total = (threads: Record<string, number>) =>
  Object.values(threads).reduce((sum, cpu) => sum + cpu, 0);

type Result = Record<string, number>;

// How long since `since` the process took to stop using CPU, for 100 ms.
async function quietAfter(pid: number, since: number) {
  let last = total(threadCpu(pid));
  let lastBusy = performance.now();
  while (performance.now() - lastBusy < QUIET_MS) {
    await pause(5);
    const cpu = total(threadCpu(pid));
    if (cpu !== last) {
      last = cpu;
      lastBusy = performance.now();
    }
  }
  return lastBusy - since;
}

// A value at a share of its way through `sorted`.
const percentile = (sorted: number[], share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;

const ascending = (a: number, b: number) => a - b;

// What the compositor reported of the frames the app painted, from what the app
// saved: how many were presented, and the time between them. The display's
// refresh interval is the compositor's word for it, which on a variable refresh
// rate is what it can do at most. A frame's own time says nothing of how long it
// took to reach the screen, as GDK predicts it from the frames before.
function frameResults(framesFile: string): Result {
  const [first, ...lines] = fs.readFileSync(framesFile, 'utf8').trim().split('\n');
  const frames = lines.map(line => {
    const [counter, frameTime, presentationTime, refreshInterval] = line.split(' ').map(Number);
    return {counter, frameTime, presentationTime, refreshInterval};
  });
  const presented = frames.filter(frame => frame.presentationTime > 0);
  const gapsInOrder = presented
    .slice(1)
    .map((frame, index) => (frame.presentationTime - presented[index].presentationTime) / 1000);
  const gaps = [...gapsInOrder].sort(ascending);
  const worst = gapsInOrder.indexOf(gaps[gaps.length - 1]);
  // A compositor with a variable refresh rate, as Mutter, may not say.
  const refreshMs =
    percentile(presented.map(frame => frame.refreshInterval).sort(ascending), 0.5) / 1000 ||
    percentile(gaps, 0.5);
  const span =
    presented.length > 1
      ? presented[presented.length - 1].presentationTime - presented[0].presentationTime
      : 0;
  return {
    framesPainted: frames.length,
    framesPresented: presented.length,
    framesLost: Number(first.split(' ')[1]),
    framesPerSecond: span > 0 ? ((presented.length - 1) * 1e6) / span : 0,
    refreshMs,
    presentGapP50: percentile(gaps, 0.5),
    presentGapP95: percentile(gaps, 0.95),
    presentGapP99: percentile(gaps, 0.99),
    presentGapMax: gaps[gaps.length - 1] ?? 0,
    // How far into the frames it came.
    presentGapMaxAtMs:
      worst >= 0 ? (presented[worst].presentationTime - presented[0].presentationTime) / 1000 : 0,
    // Gaps of more than one refresh, which a person may see as a stutter.
    stutters: gaps.filter(gap => gap > refreshMs * 1.5).length,
    // Refreshes that showed nothing new, as every one had something to show.
    refreshesMissed: gaps.reduce(
      (missed, gap) => missed + (refreshMs > 0 ? Math.max(0, Math.round(gap / refreshMs) - 1) : 0),
      0,
    ),
  };
}

// A running app: its process, and how it stops.
type App = {pid: number; stop: () => void};

// Starts the app, `command`, on the automation tool's desktop, `automation`, full screen or
// in a window of its own, or on the person's, without one, and calls `exited`
// with its status if it exits on its own.
async function startApp(
  command: string[],
  env: Record<string, string>,
  windowed: boolean,
  automation: Automation | null,
  exited: (status: string) => void,
): Promise<App> {
  if (automation == null) {
    const app = childProcess.spawn(command[0], command.slice(1), {
      env: {...process.env, ...env},
      stdio: 'ignore',
    });
    app.on('exit', code => {
      if (code != null && code !== 0) {
        exited(`status ${code}`);
      }
    });
    return {pid: app.pid as number, stop: () => app.kill()};
  }
  const {pid} = await automation.request('launch', {
    argv: command,
    env,
    window: windowed ? 'windowed' : 'fullscreen',
    // Wider than the widest the window gets, as it resizes.
    output: windowed ? {width: 1280, height: 800} : {width: 800, height: 600},
    timeoutMs: 120_000,
  });
  let stopping = false;
  automation.request('waitExit', {}).then(
    ({code, signal}) => {
      if (!stopping) {
        exited(code != null ? `status ${code}` : `signal ${signal}`);
      }
    },
    (error: Error) => {
      if (!stopping) {
        exited(error.message);
      }
    },
  );
  return {
    pid,
    stop: () => {
      stopping = true;
      void automation.request('close', {timeoutMs: 2000}).catch(() => {});
    },
  };
}

function runScenario(
  executable: string,
  scenario: Scenario,
  env: Record<string, string>,
  framesFile: string,
  appArguments: string[],
  automation: Automation | null,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const result: Result = {};
    const started = performance.now();
    let app: App | null = null;
    const appStarted = startApp(
      [executable, ...appArguments],
      env,
      scenario.resizeMs != null,
      automation,
      status => reject(new Error(`${scenario.name} exited with ${status}`)),
    ).then(running => {
      app = running;
      return running;
    }, reject);
    const pidOf = async () => (await appStarted)!.pid;
    const action =
      scenario.scrollMs != null ? 'scroll' : scenario.resizeMs != null ? 'resize' : 'none';
    const actionMs = scenario.scrollMs ?? scenario.resizeMs ?? 0;
    const timeout = setTimeout(() => {
      app?.stop();
      reject(new Error(`${scenario.name} did not finish`));
    }, 120_000 + actionMs);
    const server = http.createServer((request, response) => {
      let body = '';
      request.on('data', chunk => (body += chunk));
      request.on('end', async () => {
        const reply = (value: unknown) => {
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify(value));
        };
        if (request.url?.startsWith('/avatar')) {
          // Each row's own address, so each loads and decodes.
          response.setHeader('Content-Type', 'image/jpeg');
          response.end(AVATAR);
        } else if (request.url === '/ready') {
          result.startMs = performance.now() - started;
          renderedAt = performance.now();
          reply({kind: scenario.kind, count: scenario.count});
        } else if (request.url === '/mounted') {
          const pid = await pidOf();
          // JavaScript's frames don't wait for the main thread, so what it
          // has to mount is done when the process goes quiet.
          result.mountMs = await quietAfter(pid, renderedAt);
          result.firstScreenMs = result.startMs + result.mountMs;
          await pause(SETTLE_MS);
          result.memoryMb = memoryMb(pid);
          const before = total(threadCpu(pid));
          await pause(IDLE_MS);
          result.idleCpuPercent = ((total(threadCpu(pid)) - before) / IDLE_MS) * 100;
          if (action !== 'none') {
            actionBefore = threadCpu(pid);
            process.kill(pid, 'SIGUSR1');
          }
          reply({action, actionMs});
        } else if (request.url === '/done') {
          const pid = await pidOf();
          if (action !== 'none') {
            process.kill(pid, 'SIGUSR2');
            const after = threadCpu(pid);
            for (const [name, cpu] of Object.entries(after)) {
              if ((cpu - (actionBefore[name] ?? 0)) / actionMs > 0.02) {
                result[`${action}Cpu ${name}`] =
                  ((cpu - (actionBefore[name] ?? 0)) / actionMs) * 100;
              }
            }
            // The app waits for the compositor's last reports before it saves.
            await pause(300);
            Object.assign(result, frameResults(framesFile));
            result.memoryAfterScrollMb = memoryMb(pid);
          }
          const reported = JSON.parse(body);
          if (reported.scrolledTo != null) {
            result.scrolledTo = reported.scrolledTo;
            result.blankTicks = reported.blankTicks;
            result.scrollTicks = reported.scrollTicks;
            result.imagesLoaded = reported.imagesLoaded;
          }
          reply({});
          clearTimeout(timeout);
          app?.stop();
          server.close();
          server.closeAllConnections();
          resolve(result);
        } else {
          reply({});
        }
      });
    });
    let actionBefore: Record<string, number> = {};
    let renderedAt = 0;
    server.listen(PORT, '127.0.0.1');
  });
}

async function main() {
  const build = path.resolve(ROOT, option('build', 'build/release'));
  const runs = Number(option('runs', '3'));
  const renderer = option('renderer', 'vulkan');
  const executables = {
    main: path.join(build, 'benchmarks/bin/Benchmarks'),
    adwaita: path.join(build, 'benchmarks-adwaita/bin/AdwaitaBenchmarks'),
  };
  const executableArguments = process.argv
    .filter(arg => arg.startsWith('--bundle=') || arg === '--app=Benchmarks')
    .map(arg => arg);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-bench-'));
  const session = process.argv.includes('--session');
  // The automation tool's desktop, unless the person's: the automation tool of the build.
  const automationExecutable = session ? null : repositoryAutomation(build);
  if (!session && automationExecutable == null) {
    throw new Error(`${build} has no automation tool: build it first`);
  }
  const automation = automationExecutable != null ? Automation.spawn(automationExecutable) : null;
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    ...(session
      ? {
          HOME: home,
          LANG: 'C.UTF-8',
          XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR ?? '',
          WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY ?? '',
          GDK_BACKEND: 'wayland',
          GSETTINGS_BACKEND: 'memory',
          GTK_A11Y: 'none',
        }
      : {GSK_RENDERER: renderer}),
    BENCHMARK_FRAMES: path.join(home, 'frames'),
    ...(Object.fromEntries(
      Object.entries(process.env).filter(([key]) => key.startsWith('RNGTK_')),
    ) as Record<string, string>),
  };
  const report: Record<string, Result> = {};
  try {
    for (const scenario of SCENARIOS) {
      const results: Result[] = [];
      for (let run = 0; run < runs; run++) {
        const resizes = scenario.resizeMs != null;
        results.push(
          await runScenario(
            executables[scenario.app ?? 'main'],
            scenario,
            {...env, ...(resizes ? {BENCHMARK_RESIZE: '1'} : {})},
            env.BENCHMARK_FRAMES,
            scenario.app == null ? executableArguments : [],
            automation,
          ),
        );
        await pause(300);
      }
      const keys = new Set(results.flatMap(result => Object.keys(result)));
      // The median, but for what a single bad run must not hide.
      const WORST_OF_RUNS = new Set([
        'presentGapMax',
        'presentGapP99',
        'stutters',
        'refreshesMissed',
      ]);
      report[scenario.name] = Object.fromEntries(
        [...keys].map(key => {
          const values = results.map(result => result[key] ?? 0);
          const value = WORST_OF_RUNS.has(key) ? Math.max(...values) : median(values);
          return [key, Math.round(value * 10) / 10];
        }),
      );
      console.log(scenario.name, JSON.stringify(report[scenario.name]));
    }
  } finally {
    automation?.close();
    fs.rmSync(home, {recursive: true, force: true});
  }
}

await main();
