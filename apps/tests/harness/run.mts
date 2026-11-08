/**
 * Runs the host's screenshot tests.
 *
 * Each scenario (scenarios/) runs one screen of a tests app, built from
 * its gtk/ project as any app's is, runs its steps on it (steps.mts), and
 * compares its screenshots and accessibility trees with the references in
 * references/. The tests app links the tests' native package; the Adwaita
 * screens, and some of the tests app's in an Adwaita app, run in adwaita/,
 * which links the Adwaita package. The apps run on the desktop
 * environment.mts makes. Scenarios run side by side, each worker with a
 * Weston of its own, then the development scenarios, which run from Metro,
 * one at a time.
 *
 * Usage: node apps/tests/harness/run.mts [--update] [--no-bundle]
 *                                       [--build=DIR] [--jobs=N] [NAME...]
 *
 * NAME         A scenario's name, or a screen's, which runs its scenarios.
 *
 * --update     Saves the screenshots and trees that are new or differ from
 *              their references as the new references, instead of failing.
 *              Review the changed references before committing.
 * --no-bundle  Uses the apps' existing bundles, build/index.gtk.bundle.
 * --jobs=N     Runs N scenarios at a time (default: half the processors, up
 *              to 8).
 * --build=DIR  The repository's build, with the apps' executables
 *              (default: build/host at the repository root).
 *
 * Failed scenarios leave their screenshots, diff images, trees and the host's
 * log in build/results/<scenario>/.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {SCENARIOS} from '../scenarios/index.mts';
import {compareImages, compareTrees} from './compare.mts';
import {type Environment, createEnvironments} from './environment.mts';
import {InputClient} from './input.mts';
import {METRO_PORT, sendMetroReload, startMetro} from './metro.mts';
import {readPng} from './png.mts';
import {fail, killApp, run, runApp} from './process.mts';
import {type Scenario, referencesOf} from './scenario.mts';
import {startTestServer} from './server.mts';
import {type Checkpoint, type CheckpointKind, LogWatcher, runSteps} from './steps.mts';

const APP_DIR = path.resolve(import.meta.dirname, '..');
const REPOSITORY_ROOT = path.resolve(APP_DIR, '../..');
// The Adwaita tests' app, in adwaita/.
const ADWAITA_APP_DIR = path.join(APP_DIR, 'adwaita');
// What D-Bus knows the tests app by.
const TESTS_APPLICATION_ID = 'io.github.react_native_gtk.Tests';
const TESTS_APPLICATION_PATH = '/io/github/react_native_gtk/Tests';
const REFERENCES_DIR = path.join(APP_DIR, 'references');
const RESULTS_DIR = path.join(APP_DIR, 'build/results');
const SCENARIO_TIMEOUT_MS = 60_000;

// The references --update saved in this run, and the scenario that saved
// each, as scenarios that share a reference must agree on it.
const savedBy = new Map<string, string>();

async function main() {
  const args = process.argv.slice(2);
  const update = args.includes('--update');
  const bundle = !args.includes('--no-bundle');
  const jobsArg = args.find(arg => arg.startsWith('--jobs='));
  const jobs = jobsArg != null ? Number(jobsArg.slice('--jobs='.length)) : defaultJobs();
  if (!Number.isInteger(jobs) || jobs < 1) {
    fail(`--jobs must be a number of scenarios, not ${jobsArg}`);
  }
  const buildArg = args.find(arg => arg.startsWith('--build='));
  const buildDir = path.resolve(
    buildArg != null ? buildArg.slice('--build='.length) : path.join(REPOSITORY_ROOT, 'build/host'),
  );
  const names = args.filter(arg => !arg.startsWith('--'));
  const selects = (name: string, scenario: Scenario) =>
    scenario.name === name || scenario.screen === name;
  const unknown = names.filter(name => !SCENARIOS.some(scenario => selects(name, scenario)));
  if (unknown.length > 0) {
    fail(`Unknown scenarios or screens: ${unknown.join(', ')}`);
  }
  const scenarios = SCENARIOS.filter(
    scenario => names.length === 0 || names.some(name => selects(name, scenario)),
  );
  for (const executable of new Set(scenarios.map(scenario => appExecutable(buildDir, scenario)))) {
    if (!fs.existsSync(executable)) {
      fail(`${executable} does not exist. Build the host first.`);
    }
  }

  if (bundle) {
    for (const appDir of new Set(scenarios.map(appDirectory))) {
      run('pnpm', ['-s', 'bundle:gtk'], {cwd: appDir, stdio: 'inherit'});
      // As a release build runs it, as bytecode.
      const script = path.join(appDir, 'build/index.gtk.bundle');
      run(
        path.join(buildDir, 'hermes/bin/hermesc'),
        ['-emit-binary', '-O', '-w', '-out', `${script}.hbc`, script],
        {},
      );
      fs.renameSync(`${script}.hbc`, script);
    }
  }
  fs.rmSync(RESULTS_DIR, {recursive: true, force: true});
  fs.mkdirSync(RESULTS_DIR, {recursive: true});
  fs.mkdirSync(REFERENCES_DIR, {recursive: true});

  // The development scenarios run last, one at a time, with nothing else
  // running: they load from Metro, which sends its reload to every app
  // connected to it, and they are slower, so the load of others running
  // makes their screenshots early.
  const devScenarios = scenarios.filter(scenario => scenario.dev === true);
  const queue = scenarios.filter(scenario => scenario.dev !== true);
  const environments = await createEnvironments(
    Math.max(1, Math.min(jobs, queue.length)),
    scenarios.some(scenario => scenario.windowed === true),
    scenarios.some(scenario => referencesOf(scenario).some(file => file.endsWith('.txt'))),
    path.join(buildDir, 'tests-input/rngtk-test-input.so'),
  );
  const testServer = await startTestServer();
  const metro = devScenarios.length > 0 ? await startMetro() : null;
  let failures = 0;
  let updates = 0;
  const runAndReport = async (scenario: Scenario, environment: Environment) => {
    const {error, updated} = await runScenario(scenario, buildDir, environment, update);
    if (error != null) {
      console.log(`FAIL  ${scenario.name}: ${error}`);
      failures++;
    } else if (updated.length > 0) {
      console.log(`saved ${scenario.name}: ${updated.join(', ')}`);
      updates += updated.length;
    } else {
      console.log(`ok    ${scenario.name}`);
    }
  };
  try {
    await Promise.all(
      environments.workers.map(async environment => {
        for (let scenario = queue.shift(); scenario != null; scenario = queue.shift()) {
          await runAndReport(scenario, environment);
        }
      }),
    );
    for (const scenario of devScenarios) {
      await runAndReport(scenario, environments.workers[0]);
    }
  } finally {
    metro?.kill();
    testServer.close();
    environments.dispose();
  }
  const owned = new Set(SCENARIOS.flatMap(referencesOf));
  for (const file of fs.readdirSync(REFERENCES_DIR)) {
    if (!owned.has(file)) {
      console.warn(`warning: references/${file} belongs to no scenario`);
    }
  }

  if (failures > 0) {
    console.log(
      `\n${failures} of ${scenarios.length} scenarios failed. Results are ` +
        `in ${path.relative(process.cwd(), RESULTS_DIR)}/.`,
    );
    process.exit(1);
  }
  console.log(
    updates > 0
      ? `\nAll ${scenarios.length} scenarios passed, with ${updates} references saved. ` +
          'Review them before committing.'
      : `\nAll ${scenarios.length} scenarios passed.`,
  );
}

// Half the processors, as each scenario's host runs JavaScript, GTK and a
// software renderer, and timing-sensitive scenarios need them free, up to 8.
function defaultJobs(): number {
  return Math.max(1, Math.min(8, Math.floor(os.availableParallelism() / 2)));
}

// The directory of the app whose screen `scenario` runs.
function appDirectory(scenario: Scenario): string {
  return scenario.app === 'adwaita' ? ADWAITA_APP_DIR : APP_DIR;
}

// The executable of the app whose screen `scenario` runs, in the
// repository's build, `buildDir`, which builds each app's gtk/ project.
function appExecutable(buildDir: string, scenario: Scenario): string {
  return scenario.app === 'adwaita'
    ? path.join(buildDir, 'tests-adwaita/bin/adwaita-tests')
    : path.join(buildDir, 'tests/bin/host-tests');
}

// Runs a scenario and compares what it saved with its references. Resolves to
// why it failed, or null, and the references it wrote: with `update`, those
// that were missing or differed.
async function runScenario(
  scenario: Scenario,
  buildDir: string,
  environment: Environment,
  update: boolean,
): Promise<{error: string | null; updated: string[]}> {
  // What the scenario saves, kept if it fails: the host's log, and each
  // checkpoint, with a diff image if it differs from its reference.
  const resultsDir = path.join(RESULTS_DIR, scenario.name);
  fs.mkdirSync(resultsDir);
  const {error: runError, checkpoints} = await runHost(scenario, buildDir, environment, resultsDir);
  if (runError != null) {
    return {error: runError, updated: []};
  }

  // Compares each saved file with its reference, or, with `update`, makes it
  // the reference when the reference is missing or differs, unless this
  // scenario, or another in this run, saved it already, which it must match.
  const updated: string[] = [];
  const check = (checkpoint: Checkpoint): string | null => {
    const extension = checkpoint.kind === 'screenshot' ? 'png' : 'txt';
    const reference = path.join(REFERENCES_DIR, `${checkpoint.name}.${extension}`);
    const diff = checkpoint.file.replace(/\.png$/, '.diff.png');
    const error = !fs.existsSync(reference)
      ? `there is no ${checkpoint.kind === 'screenshot' ? 'reference' : 'accessibility tree reference'}; create it with --update`
      : checkpoint.kind === 'screenshot'
        ? compareImages(readPng(reference), readPng(checkpoint.file), diff, scenario.moving ?? [])
        : compareTrees(
            fs.readFileSync(reference, 'utf8'),
            fs.readFileSync(checkpoint.file, 'utf8'),
          );
    if (error == null || !update || checkpoint.repeat) {
      return error;
    }
    const saver = savedBy.get(reference);
    if (saver != null) {
      return `${error}, from what ${saver} saved`;
    }
    savedBy.set(reference, scenario.name);
    fs.copyFileSync(checkpoint.file, reference);
    updated.push(path.basename(reference));
    return null;
  };
  const errors = checkpoints.flatMap(checkpoint => {
    const error = check(checkpoint);
    if (error == null) {
      return [];
    }
    return checkpoints.length > 1
      ? [`${checkpoint.name}.${checkpoint.kind === 'screenshot' ? 'png' : 'txt'}: ${error}`]
      : [error];
  });
  if (errors.length === 0) {
    fs.rmSync(resultsDir, {recursive: true});
  }
  return {error: errors.length > 0 ? errors.join('\n      ') : null, updated};
}

// Runs a scenario's app to its end, on the display of `environment` it runs
// on, with its steps, saving its log and checkpoints in `resultsDir`.
// Resolves to why it failed, or null, and the checkpoints it saved.
async function runHost(
  scenario: Scenario,
  buildDir: string,
  environment: Environment,
  resultsDir: string,
): Promise<{error: string | null; checkpoints: Checkpoint[]}> {
  const display = scenario.windowed === true ? environment.windowedDisplay : environment.display;
  if (display == null) {
    return {error: 'the worker has no display for it', checkpoints: []};
  }
  // The pointer starts in the screen's corner, wherever the last scenario
  // left it, before the window shows.
  const input = await InputClient.connect(display.inputSocket);
  try {
    await input.send('move 0 0');
    return await runHostOn(
      scenario,
      buildDir,
      environment,
      display.waylandDisplay,
      input,
      resultsDir,
    );
  } finally {
    await input.releaseAll();
    input.close();
  }
}

async function runHostOn(
  scenario: Scenario,
  buildDir: string,
  environment: Environment,
  waylandDisplay: string,
  input: InputClient,
  resultsDir: string,
): Promise<{error: string | null; checkpoints: Checkpoint[]}> {
  const steps = scenario.steps;
  // Where the host saves each checkpoint, before it moves to its name.
  const captures: Record<CheckpointKind, string> = {
    screenshot: path.join(resultsDir, 'capture.png'),
    tree: path.join(resultsDir, 'capture.txt'),
  };
  const trees = steps.some(step => step.startsWith('tree '));
  const env: Record<string, string> = {
    ...environment.env,
    ...scenario.environment,
    WAYLAND_DISPLAY: waylandDisplay,
    RNGTK_SCREENSHOT: captures.screenshot,
    RNGTK_SCREENSHOT_ON_SIGNAL: '1',
  };
  if (scenario.resize != null) {
    env.RNGTK_RESIZE = scenario.resize;
  }
  if (scenario.languages != null) {
    env.LANGUAGE = scenario.languages;
  }
  if (trees) {
    env.GTK_A11Y = 'atspi';
    env.AT_SPI_BUS_ADDRESS = environment.accessibilityBus ?? '';
    env.RNGTK_ACCESSIBILITY_TREE = captures.tree;
  }
  env.XDG_CONFIG_HOME = environment.configDir({
    textScale: scenario.textScale ?? 1,
    colorScheme: scenario.colorScheme ?? 'light',
    animations: scenario.animations,
    reducedMotion: scenario.reducedMotion,
  });
  // libadwaita takes the desktop's color scheme from its portal or its
  // GSettings, not from GTK's settings, unless this says it.
  env.ADW_DEBUG_COLOR_SCHEME = scenario.colorScheme === 'dark' ? 'prefer-dark' : 'default';
  // How many times the app started, which React Native logs.
  const starting = `Running "${scenario.screen}"`;
  const starts = (log: string) => log.split(starting).length - 1;
  const reloadAfter = scenario.metroReload === true ? starting : scenario.metroReload;
  const log = new LogWatcher();
  if (reloadAfter !== undefined) {
    void log.waitFor(reloadAfter, 0, SCENARIO_TIMEOUT_MS).then(sendMetroReload, () => {});
  }
  let checkpoints: Checkpoint[] = [];
  let stepsError: Error | undefined;
  const appArguments = [
    scenario.dev === true
      ? `--dev-server=localhost:${METRO_PORT}`
      : `--bundle=${path.join(appDirectory(scenario), 'build/index.gtk.bundle')}`,
    scenario.screen,
  ];
  const result = await runApp(
    scenario.dbusActivated === true ? 'dbus-run-session' : appExecutable(buildDir, scenario),
    scenario.dbusActivated === true
      ? [
          '--',
          'sh',
          '-c',
          `"$0" --gapplication-service "$@" & until gdbus call --session --dest ${TESTS_APPLICATION_ID} --object-path ${TESTS_APPLICATION_PATH} --method org.freedesktop.Application.Activate '{}' >/dev/null 2>&1; do sleep 0.1; done; wait`,
          appExecutable(buildDir, scenario),
          ...appArguments,
        ]
      : appArguments,
    env,
    SCENARIO_TIMEOUT_MS,
    child => {
      runSteps(steps, child, input, log, captures, (kind, name, repeat) =>
        path.join(
          resultsDir,
          `${name}${repeat ? '.again' : ''}.${kind === 'screenshot' ? 'png' : 'txt'}`,
        ),
      ).then(
        saved => {
          checkpoints = saved;
        },
        (error: Error) => {
          stepsError = error;
          killApp(child);
        },
      );
    },
    data => log.append(data),
  );
  fs.writeFileSync(path.join(resultsDir, 'host.log'), result.log);
  const failed = (error: string) => ({error, checkpoints: []});

  if (stepsError != null) {
    return failed(`the steps did not run: ${stepsError.message}`);
  }
  if (result.error != null) {
    return failed(`the host did not run: ${result.error.message}`);
  }
  if (result.status !== 0) {
    return failed(
      result.signal === 'SIGKILL'
        ? `the host did not finish in ${SCENARIO_TIMEOUT_MS / 1000} seconds`
        : `the host exited with status ${result.status ?? result.signal}`,
    );
  }
  // glog's errors and fatal errors, which include JavaScript errors, and GLib's
  // criticals and warnings, from GTK, libadwaita and the libraries under them.
  const errors = result.log
    .split('\n')
    .filter(line => /^[EF]\d{4} |CRITICAL|-WARNING \*\*/.test(line))
    .filter(line => !(scenario.expectedErrors ?? []).some(expected => line.includes(expected)));
  if (errors.length > 0) {
    return failed(`the host reported errors:\n      ${errors.join('\n      ')}`);
  }
  const missing = (scenario.expectedLog ?? []).filter(text => !result.log.includes(text));
  if (missing.length > 0) {
    return failed(`the host did not log: ${missing.join(', ')}`);
  }
  if (reloadAfter !== undefined && starts(result.log) < 2) {
    return failed("the app did not start again on Metro's reload");
  }
  return {error: null, checkpoints};
}

main().catch((error: unknown) =>
  fail(error instanceof Error ? (error.stack ?? error.message) : String(error)),
);
