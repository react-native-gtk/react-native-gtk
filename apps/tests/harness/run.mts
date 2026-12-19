/**
 * Runs the host's screenshot tests.
 *
 * Each scenario (scenarios/) runs one screen of a tests app, built as any
 * app is, runs its steps on it (steps.mts), and compares its screenshots and
 * accessibility trees with the references in references/. The tests app links the tests' native package; the Adwaita
 * screens, and some of the tests app's in an Adwaita app, run in adwaita/,
 * which links the Adwaita package. The apps run on the automation tool's desktop
 * (packages/automation). Scenarios run side by side, each worker with a
 * automation tool of its own, then the development scenarios, which run from Metro,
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
 * --jobs=N     Runs N scenarios at a time (default: one for each
 *              processor).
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
import {compareImages, compareText} from './compare.mts';
import {Automation, repositoryAutomation} from '@react-native-gtk/automation';
import {METRO_PORT, sendMetroMessage, startMetro} from './metro.mts';
import {readPng} from './png.mts';
import {fail, run} from './process.mts';
import {type Scenario, referencesOf} from './scenario.mts';
import {startTestServer} from './server.mts';
import {type Checkpoint, checkpointExtension, runSteps} from './steps.mts';

const APP_DIR = path.resolve(import.meta.dirname, '..');
const REPOSITORY_ROOT = path.resolve(APP_DIR, '../..');
// The Adwaita tests' app, in adwaita/.
const ADWAITA_APP_DIR = path.join(APP_DIR, 'adwaita');
// The tests app's application ID, which D-Bus knows it by, and which names
// its directories.
const TESTS_APPLICATION_ID = 'io.github.react_native_gtk.Tests';
const REFERENCES_DIR = path.join(APP_DIR, 'references');
const RESULTS_DIR = path.join(APP_DIR, 'build/results');
const SCENARIO_TIMEOUT_MS = 60_000;
// The screen's size, which a full screen window fills.
const SCREEN = {width: 800, height: 600};

// A worker's automation tool, which a scenario that doesn't finish in time replaces.
type Worker = {automation: Automation};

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
  const automation = repositoryAutomation(buildDir);
  if (automation == null) {
    fail(`${buildDir} has no automation tool. Build the host first.`);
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
  const workers: Worker[] = Array.from({length: Math.max(1, Math.min(jobs, queue.length))}, () => ({
    automation: Automation.spawn(automation),
  }));
  const testServer = await startTestServer();
  const metro =
    devScenarios.length > 0 ? await startMetro(path.join(RESULTS_DIR, 'metro.log')) : null;
  let failures = 0;
  let updates = 0;
  const runAndReport = async (scenario: Scenario, worker: Worker) => {
    const {error, updated} = await runScenario(scenario, buildDir, worker, update);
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
      workers.map(async worker => {
        for (let scenario = queue.shift(); scenario != null; scenario = queue.shift()) {
          await runAndReport(scenario, worker);
        }
      }),
    );
    for (const scenario of devScenarios) {
      await runAndReport(scenario, workers[0]);
    }
  } finally {
    metro?.kill();
    testServer.close();
    for (const worker of workers) {
      worker.automation.close();
    }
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

// One for each processor: settling waits for what each app does, however
// busy the machine.
function defaultJobs(): number {
  return os.availableParallelism();
}

// The directory of the app whose screen `scenario` runs.
function appDirectory(scenario: Scenario): string {
  return scenario.app === 'adwaita' ? ADWAITA_APP_DIR : APP_DIR;
}

// The executable of the app whose screen `scenario` runs, in the
// repository's build, `buildDir`, which builds each app as any app is built.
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
  worker: Worker,
  update: boolean,
): Promise<{error: string | null; updated: string[]}> {
  // What the scenario saves, kept if it fails: the host's log, and each
  // checkpoint, with a diff image if it differs from its reference.
  const resultsDir = path.join(RESULTS_DIR, scenario.name);
  fs.mkdirSync(resultsDir);
  const {error: runError, checkpoints} = await runHost(scenario, buildDir, worker, resultsDir);
  if (runError != null) {
    return {error: runError, updated: []};
  }

  // Compares each saved file with its reference, or, with `update`, makes it
  // the reference when the reference is missing or differs, unless this
  // scenario, or another in this run, saved it already, which it must match.
  const updated: string[] = [];
  // In the screenshots' pixels, which the scale multiplies.
  const moving = (scenario.moving ?? []).map(
    rectangle => rectangle.map(value => value * (scenario.scale ?? 1)) as typeof rectangle,
  );
  const check = (checkpoint: Checkpoint): string | null => {
    const extension = checkpointExtension(checkpoint.kind);
    const reference = path.join(REFERENCES_DIR, `${checkpoint.name}.${extension}`);
    const diff = checkpoint.file.replace(/\.png$/, '.diff.png');
    const error = !fs.existsSync(reference)
      ? `there is no ${{screenshot: 'reference', tree: 'accessibility tree reference', desktop: 'desktop reference'}[checkpoint.kind]}; create it with --update`
      : checkpoint.kind === 'screenshot'
        ? compareImages(readPng(reference), readPng(checkpoint.file), diff, moving)
        : compareText(
            fs.readFileSync(reference, 'utf8'),
            fs.readFileSync(checkpoint.file, 'utf8'),
            checkpoint.kind === 'tree'
              ? 'the accessibility tree'
              : 'what the app shows on the desktop',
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
      ? [`${checkpoint.name}.${checkpointExtension(checkpoint.kind)}: ${error}`]
      : [error];
  });
  if (errors.length === 0) {
    fs.rmSync(resultsDir, {recursive: true});
  }
  return {error: errors.length > 0 ? errors.join('\n      ') : null, updated};
}

// Runs a scenario's app to its end, on the worker's automation tool, with its steps,
// saving its log and checkpoints in `resultsDir`, or replaces the automation tool if
// it doesn't end in time. Resolves to why it failed, or null, and the
// checkpoints it saved.
async function runHost(
  scenario: Scenario,
  buildDir: string,
  worker: Worker,
  resultsDir: string,
): Promise<{error: string | null; checkpoints: Checkpoint[]}> {
  const {automation} = worker;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<{error: string; checkpoints: Checkpoint[]}>(resolve => {
    timer = setTimeout(() => {
      automation.close();
      worker.automation = Automation.spawn(repositoryAutomation(buildDir)!);
      resolve({
        error: `the host did not finish in ${SCENARIO_TIMEOUT_MS / 1000} seconds`,
        checkpoints: [],
      });
    }, SCENARIO_TIMEOUT_MS);
  });
  try {
    return await Promise.race([runHostOn(scenario, buildDir, automation, resultsDir), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// A data directory where the scenario's app has kept that it lays out right
// to left, as I18nManager.forceRTL keeps it: in the tests app's directory, or
// the Adwaita tests app's, which has no application ID, and which its screen
// names.
function rightToLeftData(scenario: Scenario, resultsDir: string): string {
  const data = path.join(resultsDir, 'data');
  const appData = path.join(
    data,
    scenario.app === 'adwaita' ? scenario.screen : TESTS_APPLICATION_ID,
  );
  fs.mkdirSync(appData, {recursive: true});
  fs.writeFileSync(path.join(appData, 'i18n-manager.ini'), '[I18nUtil]\nforceRTL=true\n');
  return data;
}

async function runHostOn(
  scenario: Scenario,
  buildDir: string,
  automation: Automation,
  resultsDir: string,
): Promise<{error: string | null; checkpoints: Checkpoint[]}> {
  const failed = (error: string) => ({error, checkpoints: []});
  const saveLog = async () => {
    const {text} = await automation.request('logs', {from: 0});
    fs.writeFileSync(path.join(resultsDir, 'host.log'), text);
    return text;
  };
  const appArguments = [
    scenario.dev === true
      ? `--dev-server=localhost:${METRO_PORT}`
      : `--bundle=${path.join(appDirectory(scenario), 'build/index.gtk.bundle')}`,
    `--app=${scenario.screen}`,
  ];
  const opened = scenario.opened ?? [];
  const executable = appExecutable(buildDir, scenario);
  try {
    await automation.request('launch', {
      // As its D-Bus service runs it, for an app the desktop activates.
      argv: [
        executable,
        ...(scenario.dbusActivated === true ? ['--gapplication-service'] : []),
        ...appArguments,
        ...(scenario.dbusActivated === true ? [] : opened),
      ],
      dbusActivate: scenario.dbusActivated === true ? TESTS_APPLICATION_ID : undefined,
      open: scenario.dbusActivated === true && opened.length > 0 ? opened : undefined,
      env: {
        PATH: process.env.PATH ?? '',
        // Where an app built in GNOME's Flatpak SDK finds the libraries the
        // SDK's extensions have, such as the compiler's.
        ...(process.env.LD_LIBRARY_PATH != null && {LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH}),
        // GTK warns when sizes are asked for while it allocates, which the
        // views must not do.
        GTK_DEBUG: 'geometry',
        ...(scenario.rightToLeft === true && {
          XDG_DATA_HOME: rightToLeftData(scenario, resultsDir),
        }),
      },
      window: scenario.windowed === true ? 'windowed' : 'fullscreen',
      windowShadows: scenario.windowShadows,
      output: {...SCREEN, scale: scenario.scale},
      settings: {
        textScale: scenario.textScale,
        fontName: scenario.fontName,
        colorScheme: scenario.colorScheme,
        accentColor: scenario.accentColor,
        highContrast: scenario.highContrast,
        animations: scenario.animations,
        reducedMotion: scenario.reducedMotion,
        overlayScrolling: scenario.overlayScrolling,
      },
      languages: scenario.languages,
      accessibility: referencesOf(scenario).some(
        file => file.endsWith('.txt') && !file.endsWith('.desktop.txt'),
      ),
      portal: scenario.portal,
    });
  } catch (error) {
    await saveLog();
    return failed(`the host did not run: ${(error as Error).message}`);
  }

  // How many times the app started, which React Native logs.
  const starting = `Running "${scenario.screen}"`;
  const reloadAfter = scenario.metroReload === true ? starting : scenario.metroReload;
  if (reloadAfter !== undefined) {
    automation
      .request('waitLog', {text: reloadAfter, from: 0, timeoutMs: SCENARIO_TIMEOUT_MS})
      .then(() => sendMetroMessage('reload'))
      .catch(() => {});
  }
  let stepsError: string | null = null;
  let checkpoints: Checkpoint[] = [];
  const errors: string[] = [];
  try {
    const ran = await runSteps(
      automation,
      scenario.steps,
      (scenario.moving ?? []).length > 0,
      (kind, name, repeat) =>
        path.join(resultsDir, `${name}${repeat ? '.again' : ''}.${checkpointExtension(kind)}`),
    );
    checkpoints = ran.checkpoints;
    errors.push(...ran.errors);
  } catch (error) {
    stepsError = (error as Error).message;
  }
  // The app closes as a person closes its windows, or as the session ends,
  // unless its steps ended it.
  let exitError: string | null = null;
  try {
    const exited =
      scenario.exits === true
        ? await automation.request('waitExit', {})
        : await automation.request('close', {logout: scenario.logout});
    errors.push(...exited.errors);
    if (exited.killed) {
      exitError = `the host did not exit once ${scenario.exits === true ? 'its steps ended it' : scenario.logout ? 'the session ended' : 'its windows were closed'}, and was killed`;
    } else if (exited.code !== 0) {
      exitError = `the host exited with ${exited.code != null ? `status ${exited.code}` : `signal ${exited.signal}`}`;
    }
  } catch (error) {
    exitError = `the host did not close: ${(error as Error).message}`;
  }
  const log = await saveLog();

  if (stepsError != null) {
    return failed(`the steps did not run: ${stepsError}`);
  }
  if (exitError != null) {
    return failed(exitError);
  }
  const unexpected = errors.filter(
    line => !(scenario.expectedErrors ?? []).some(expected => line.includes(expected)),
  );
  if (unexpected.length > 0) {
    return failed(`the host reported errors:\n      ${unexpected.join('\n      ')}`);
  }
  const missing = (scenario.expectedLog ?? []).filter(text => !log.includes(text));
  if (missing.length > 0) {
    return failed(`the host did not log: ${missing.join(', ')}`);
  }
  if (reloadAfter !== undefined && log.split(starting).length - 1 < 2) {
    return failed("the app did not start again on Metro's reload");
  }
  return {error: null, checkpoints};
}

main().catch((error: unknown) =>
  fail(error instanceof Error ? (error.stack ?? error.message) : String(error)),
);
