/**
 * Measures a release build: startup, memory, the time to mount many views, idle
 * CPU and scrolling a long list, each in a new process, on the automation tool's
 * headless desktop (@react-native-gtk/automation), whose profiler collects GTK's
 * marks of each frame, from outside the app.
 * The benchmarks' Adwaita app (adwaita/) mounts and resizes a settings page,
 * with libadwaita's widgets and in plain views, which says what GTK's and React
 * Native's layouts agreeing costs.
 *
 * Usage: node apps/benchmarks/run.mts [--build=DIR] [--runs=N] [--only=TEXT]
 *        [--scroll=MS] [--resize=MS] [--renderer=NAME] [--mutter]
 *
 * --build     The release build (default: build/release at the repository root).
 * --runs      How many times to run each scenario; the median is shown (default 3).
 * --only      Runs the scenarios whose names have this in them.
 * --scroll    How long to scroll the long list, in milliseconds (default 5000).
 * --resize    How long to resize the window, in milliseconds (default 5000).
 * --renderer  GSK_RENDERER (default: vulkan, on Mesa's software driver, as the
 *             screenshot tests), on the automation tool's compositor, whose frame
 *             times are not a GPU's or a real display's.
 * --mutter    Runs the apps on GNOME's compositor, Mutter, headless, with the
 *             machine's GPU and GTK's own choice of renderer, as a person's
 *             desktop runs them. It takes the machine's Mutter, and skips the
 *             resizing scenarios, as nothing drives the window there yet.
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {Automation, frames, repositoryAutomation, type Frame} from '@react-native-gtk/automation';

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
  // What it does once mounted, for how long, measuring each frame: the app
  // scrolls, or the automation tool resizes its window, a step each refresh, in
  // a window of its own size rather than full screen.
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
// The window's widths while it resizes, a step each refresh, from its widest to
// its narrowest and back, at its height.
const NARROWEST_WIDTH = 400;
const WIDEST_WIDTH = 960;
const RESIZE_STEP = 16;
const RESIZE_HEIGHT = 600;
const REFRESH_MS = 1000 / 60;
const AVATAR = fs.readFileSync(path.join(ROOT, 'apps/tests/assets/photo.jpg'));

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
// The monotonic clock, as GTK's marks count it, in microseconds.
const monotonicUs = () => Number(process.hrtime.bigint() / 1000n);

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

// What GTK's marks say of the app's frames: how many its frame clock ran and the
// compositor presented, how long each took the app, and the time between those
// presented. The display's refresh interval is the median of those gaps, as GTK
// marks none.
function frameResults(list: Frame[]): Result {
  const presented = list.flatMap(frame => (frame.presentedUs != null ? [frame.presentedUs] : []));
  const gapsInOrder = presented.slice(1).map((at, index) => (at - presented[index]) / 1000);
  const gaps = [...gapsInOrder].sort(ascending);
  const worst = gapsInOrder.indexOf(gaps[gaps.length - 1]);
  const refreshMs = percentile(gaps, 0.5);
  const durations = list.map(frame => frame.durationUs / 1000).sort(ascending);
  const span = presented.length > 1 ? presented[presented.length - 1] - presented[0] : 0;
  return {
    frames: list.length,
    framesPresented: presented.length,
    framesPerSecond: span > 0 ? ((presented.length - 1) * 1e6) / span : 0,
    // The app's own time for a frame, from its frame clock's start to its end.
    frameMsP50: percentile(durations, 0.5),
    frameMsP95: percentile(durations, 0.95),
    frameMsMax: durations[durations.length - 1] ?? 0,
    refreshMs,
    presentGapP50: refreshMs,
    presentGapP95: percentile(gaps, 0.95),
    presentGapP99: percentile(gaps, 0.99),
    presentGapMax: gaps[gaps.length - 1] ?? 0,
    // How far into the frames it came.
    presentGapMaxAtMs: worst >= 0 ? (presented[worst] - presented[0]) / 1000 : 0,
    // Gaps of more than one refresh, which a person may see as a stutter.
    stutters: gaps.filter(gap => gap > refreshMs * 1.5).length,
    // Refreshes that showed nothing new, as every one had something to show.
    refreshesMissed: gaps.reduce(
      (missed, gap) => missed + (refreshMs > 0 ? Math.max(0, Math.round(gap / refreshMs) - 1) : 0),
      0,
    ),
  };
}

// The window's sizes, a step each refresh, for `ms`, from its widest to its
// narrowest and back.
function resizeActions(ms: number) {
  const actions: Array<
    {type: 'resize'; width: number; height: number} | {type: 'wait'; ms: number}
  > = [];
  let width = WIDEST_WIDTH;
  let direction = -1;
  for (let step = 0; step * REFRESH_MS < ms; step++) {
    // Whole milliseconds, a refresh on average.
    const wait = Math.round((step + 1) * REFRESH_MS) - Math.round(step * REFRESH_MS);
    actions.push({type: 'resize', width, height: RESIZE_HEIGHT}, {type: 'wait', ms: wait});
    const next = width + direction * RESIZE_STEP;
    if (next < NARROWEST_WIDTH || next > WIDEST_WIDTH) {
      direction = -direction;
    }
    width += direction * RESIZE_STEP;
  }
  return actions;
}

// A running app: its process, when it was started, and how it stops.
type App = {pid: number; spawnedUs: number; stop: () => void};

// Starts the app, `command`, with the automation tool, `automation`, full screen or
// in a window of its own, on its compositor or on Mutter, and calls `exited`
// with its status if it exits on its own.
async function startApp(
  command: string[],
  env: Record<string, string>,
  windowed: boolean,
  mutter: boolean,
  automation: Automation,
  exited: (status: string) => void,
): Promise<App> {
  const {pid, spawnedUs} = await automation.request('launch', {
    argv: command,
    env,
    compositor: mutter ? 'mutter' : 'automation',
    window: windowed || mutter ? 'windowed' : 'fullscreen',
    // Wider than the widest the window gets, as it resizes.
    output: windowed || mutter ? {width: 1280, height: 800} : {width: 800, height: 600},
    profile: true,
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
    spawnedUs,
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
  appArguments: string[],
  mutter: boolean,
  automation: Automation,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const result: Result = {};
    let app: App | null = null;
    const appStarted = startApp(
      [executable, ...appArguments],
      env,
      scenario.resizeMs != null,
      mutter,
      automation,
      status => reject(new Error(`${scenario.name} exited with ${status}`)),
    ).then(running => {
      app = running;
      return running;
    }, reject);
    const pidOf = async () => (await appStarted)!.pid;
    // When the app was started, on the monotonic clock.
    const spawnedUs = async () => (await appStarted)!.spawnedUs;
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
      request.on('end', () => {
        handle(body, request.url, response).catch((error: unknown) => {
          response.destroy();
          finish();
          reject(error);
        });
      });
    });
    // Ends the run: its timeout, its app and its server.
    const finish = () => {
      clearTimeout(timeout);
      app?.stop();
      server.close();
      server.closeAllConnections();
    };
    const handle = async (body: string, url: string | undefined, response: http.ServerResponse) => {
      const reply = (value: unknown) => {
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(value));
      };
      if (url?.startsWith('/avatar')) {
        // Each row's own address, so each loads and decodes.
        response.setHeader('Content-Type', 'image/jpeg');
        response.end(AVATAR);
      } else if (url === '/ready') {
        const readyUs = monotonicUs();
        renderedAt = performance.now();
        result.startMs = (readyUs - (await spawnedUs())) / 1000;
        reply({kind: scenario.kind, count: scenario.count});
      } else if (url === '/mounted') {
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
          actionFromUs = monotonicUs();
          if (action === 'resize') {
            resizing = automation.request('act', {actions: resizeActions(actionMs)});
          }
        }
        reply({action, actionMs});
      } else if (url === '/done') {
        const pid = await pidOf();
        const actionToUs = monotonicUs();
        await resizing;
        if (action !== 'none') {
          const after = threadCpu(pid);
          for (const [name, cpu] of Object.entries(after)) {
            if ((cpu - (actionBefore[name] ?? 0)) / actionMs > 0.02) {
              result[`${action}Cpu ${name}`] = ((cpu - (actionBefore[name] ?? 0)) / actionMs) * 100;
            }
          }
        }
        // The last frames' presentations, and the profiler's last drain.
        await pause(300);
        const marks = await automation.request('marks', {from: 0});
        if (marks.start > 0) {
          throw new Error(`${scenario.name} made more marks than the automation tool keeps`);
        }
        const appFrames = frames(marks.marks, pid);
        const firstPresented = appFrames.find(frame => frame.presentedUs != null)?.presentedUs;
        if (firstPresented != null) {
          // From the app's start until the compositor showed its first frame.
          result.firstFrameMs = (firstPresented - (await spawnedUs())) / 1000;
        }
        if (action !== 'none') {
          Object.assign(
            result,
            frameResults(
              appFrames.filter(
                frame => frame.startUs >= actionFromUs && frame.startUs < actionToUs,
              ),
            ),
          );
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
        finish();
        resolve(result);
      } else {
        reply({});
      }
    };
    let actionBefore: Record<string, number> = {};
    let actionFromUs = 0;
    let resizing: Promise<unknown> = Promise.resolve();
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
  const mutter = process.argv.includes('--mutter');
  const automationExecutable = repositoryAutomation(build);
  if (automationExecutable == null) {
    throw new Error(`${build} has no automation tool: build it first`);
  }
  const automation = Automation.spawn(automationExecutable);
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    // On the GPU, the shaders the first run compiles, which a person's next
    // start of the app finds in the cache.
    ...(mutter
      ? {MESA_SHADER_CACHE_DIR: path.join(home, 'shader-cache')}
      : {GSK_RENDERER: renderer}),
    ...(Object.fromEntries(
      Object.entries(process.env).filter(([key]) => key.startsWith('RNGTK_')),
    ) as Record<string, string>),
  };
  const report: Record<string, Result> = {};
  try {
    for (const scenario of SCENARIOS) {
      if (mutter && scenario.resizeMs != null) {
        console.log(scenario.name, 'skipped: nothing resizes the window on Mutter yet');
        continue;
      }
      const results: Result[] = [];
      for (let run = 0; run < runs; run++) {
        results.push(
          await runScenario(
            executables[scenario.app ?? 'main'],
            scenario,
            env,
            scenario.app == null ? executableArguments : [],
            mutter,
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
    automation.close();
    fs.rmSync(home, {recursive: true, force: true});
  }
}

await main();
