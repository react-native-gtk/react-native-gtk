#!/usr/bin/env node
/**
 * `npm create react-native-gtk <name>`: creates a native Linux app, ready to
 * run.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {styleText} = require('node:util');

const TEMPLATE_DIR = path.join(__dirname, 'template');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
const USAGE = `Usage: npm create react-native-gtk [name] -- [options]

In a terminal, it asks for the app's name if you don't give it.

  [name]                  The app's name, such as "My App" or my-app, which
                          also names its directory, its package and its
                          executable (my-app), or . for the current directory,
                          if it's empty

  --display-name=<name>   The app's name as people see it, such as My App
                          (default: from its name)
  --application-id=<id>   What the desktop knows the app by, such as
                          com.example.MyApp (default: org.example and its name)
  --no-flatpak            Builds and ships it with the system's libraries
                          rather than as a Flatpak, as distributions' packages
                          do: for those who know they need it
  --no-git                Doesn't make it a Git repository
  --no-install            Doesn't install its dependencies
  -y, --yes               Asks nothing, and takes the defaults
  --packages=<directory>  Takes @react-native-gtk's packages from tarballs
                          there, to test them before they are published`;

const DEFAULT_NAME = 'My App';
const DISCORD = 'https://discord.gg/uAdxth24wA';
const FLATPAK_SETUP = 'https://flatpak.org/setup/';

// Removes what this made, which wasn't there before: the app's directory, or
// what it wrote into the current one.
let removeCreated = () => {};

function fail(message) {
  console.error(message);
  // So that trying again finds nothing in the way.
  removeCreated();
  process.exit(1);
}

// What keeps this machine from building apps, or nothing: they build for
// Linux on x86_64, with the Node.js the package's engines name.
function machineProblem() {
  if (process.platform !== 'linux') {
    return 'React Native GTK apps build and run on Linux.';
  }
  if (process.arch !== 'x64') {
    return `React Native GTK apps build for x86_64 only, and this is ${process.arch}.`;
  }
  const needed = MANIFEST.engines.node.replace(/^>=/, '');
  const [major, minor] = process.versions.node.split('.').map(Number);
  const [neededMajor, neededMinor] = needed.split('.').map(Number);
  if (major < neededMajor || (major === neededMajor && minor < neededMinor)) {
    return `React Native GTK needs Node.js ${needed} or later, and this is ${process.versions.node}.`;
  }
  return undefined;
}

const PROJECT_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;

// The words of a project's name: my-app, my_app and MyApp have My and App.
const nameWords = name =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(word => word[0].toUpperCase() + word.slice(1));

// The project's name, which names its directory, its package and its
// executable, from the app's: a project's name as it is, and my-app for
// My App.
function projectName(name) {
  const trimmed = name.trim();
  if (PROJECT_NAME.test(trimmed)) {
    return trimmed;
  }
  return trimmed
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// The app's name as people see it, from its name: My App for my-app, and a
// name with spaces as it is.
function displayName(name) {
  const trimmed = name.trim();
  return PROJECT_NAME.test(trimmed) ? nameWords(trimmed).join(' ') : trimmed;
}

// The application ID's default, from the project's name: org.example.MyApp,
// as application IDs avoid -.
const defaultApplicationId = project => `org.example.${nameWords(project).join('')}`;

// What's wrong with an app's name, or nothing.
function nameProblem(name) {
  if (name === '.') {
    return undefined;
  }
  return PROJECT_NAME.test(projectName(name))
    ? undefined
    : `${name.trim() || 'That'} can't name an app: start it with a letter.`;
}

// What's wrong with the app's name as people see it, or nothing.
function displayNameProblem(name) {
  return name.trim() ? undefined : 'The app needs a name people see.';
}

// What's wrong with an application ID, or nothing.
function applicationIdProblem(applicationId) {
  return /^[A-Za-z_-][A-Za-z0-9_-]*(\.[A-Za-z_-][A-Za-z0-9_-]*)+$/.test(applicationId)
    ? undefined
    : `${applicationId} is no application ID, such as com.example.MyApp.`;
}

// Where an app of this name goes: its directory, the project's name, and the
// app's as people see it. The current directory for `.`, named after it.
function place(name) {
  if (name === '.') {
    const directory = process.cwd();
    const base = path.basename(directory);
    return {directory, project: projectName(base), displayName: displayName(base)};
  }
  const project = projectName(name);
  return {directory: path.resolve(project), project, displayName: displayName(name)};
}

// What keeps an app from going where its name puts it, or nothing.
function placeProblem(name) {
  const {directory, project} = place(name);
  if (name === '.') {
    if (!PROJECT_NAME.test(project)) {
      return `${path.basename(directory)} can't name an app: start it with a letter.`;
    }
    // A repository just cloned has its .git.
    const files = fs.readdirSync(directory).filter(file => file !== '.git');
    return files.length === 0 ? undefined : `${directory} isn't empty.`;
  }
  return fs.existsSync(directory) ? `${directory} exists already.` : undefined;
}

function parseArguments(args) {
  const options = {install: true, git: true, yes: false};
  for (const arg of args) {
    if (arg === '--no-install') {
      options.install = false;
    } else if (arg === '--no-flatpak') {
      options.flatpak = false;
    } else if (arg === '--no-git') {
      options.git = false;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg.startsWith('--display-name=')) {
      options.displayName = arg.slice('--display-name='.length).trim();
    } else if (arg.startsWith('--application-id=')) {
      options.applicationId = arg.slice('--application-id='.length);
    } else if (arg.startsWith('--packages=')) {
      options.packages = path.resolve(arg.slice('--packages='.length));
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith('-')) {
      fail(`Unknown option ${arg}.\n\n${USAGE}`);
    } else if (options.name == null) {
      options.name = arg;
    } else {
      fail(`Only one name, not ${arg} too.\n\n${USAGE}`);
    }
  }
  const problem =
    (options.name != null ? nameProblem(options.name) : undefined) ??
    (options.displayName != null ? displayNameProblem(options.displayName) : undefined) ??
    (options.applicationId != null ? applicationIdProblem(options.applicationId) : undefined);
  if (problem != null) {
    fail(problem);
  }
  return options;
}

// Asks for the app's name in a terminal, with `prompts`, unless the arguments
// gave it, and takes the default without one.
async function askName(options, prompts) {
  if (options.name != null || prompts == null) {
    return options.name ?? DEFAULT_NAME;
  }
  const name = await prompts.text({
    message: "What's your app called?",
    placeholder: DEFAULT_NAME,
    defaultValue: DEFAULT_NAME,
    validate: text => {
      const value = text || DEFAULT_NAME;
      return nameProblem(value) ?? placeProblem(value);
    },
  });
  if (prompts.isCancel(name)) {
    prompts.cancel('No app this time. See you soon!');
    process.exit(0);
  }
  return name;
}

// Copies the template, replacing its placeholders, escaped in JSON files.
function copyTemplate(from, to, replacements) {
  fs.mkdirSync(to, {recursive: true});
  for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
    const source = path.join(from, entry.name);
    // npm would leave a .gitignore out of this package.
    const target = path.join(to, entry.name.replace(/^_gitignore$/, '.gitignore'));
    if (entry.isDirectory()) {
      copyTemplate(source, target, replacements);
    } else {
      let content = fs.readFileSync(source, 'utf8');
      const escape = target.endsWith('.json')
        ? value => JSON.stringify(value).slice(1, -1)
        : value => value;
      for (const [placeholder, value] of replacements) {
        content = content.replaceAll(placeholder, escape(value));
      }
      fs.writeFileSync(target, content);
    }
  }
}

// Names the app's package after the project, in lower case, as npm wants, and
// with `packagesDir`, takes @react-native-gtk's packages from its tarballs.
function writePackageJson(directory, name, packagesDir) {
  const file = path.join(directory, 'package.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifest.name = name.toLowerCase();
  if (packagesDir != null) {
    const tarballs = {};
    for (const tarball of fs.readdirSync(packagesDir)) {
      const packageName = tarball.match(/^react-native-gtk-(.+)-\d+\.\d+\.\d+.*\.tgz$/)?.[1];
      if (packageName != null) {
        tarballs[`@react-native-gtk/${packageName}`] = `file:${path.join(packagesDir, tarball)}`;
      }
    }
    // All directly, as what's unpublished isn't found as a dependency's, and
    // what the app develops with as it does.
    for (const [packageName, tarball] of Object.entries(tarballs)) {
      const dependencies =
        manifest.devDependencies?.[packageName] != null
          ? manifest.devDependencies
          : manifest.dependencies;
      dependencies[packageName] = tarball;
    }
    manifest.overrides = tarballs;
  }
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

// Builds and ships the app with the system's libraries, rather than as a
// Flatpak, as its app.json says.
function writeWithoutFlatpak(directory) {
  const file = path.join(directory, 'app.json');
  const appJson = JSON.parse(fs.readFileSync(file, 'utf8'));
  appJson.gtk.flatpak = false;
  fs.writeFileSync(file, `${JSON.stringify(appJson, null, 2)}\n`);
}

// Whether a command is on the PATH.
const isOnPath = command =>
  (process.env.PATH ?? '')
    .split(path.delimiter)
    .some(directory => directory && fs.existsSync(path.join(directory, command)));

const git = (args, cwd) => childProcess.spawnSync('git', args, {cwd, stdio: 'ignore'}).status === 0;

// Whether the app can be a Git repository of its own: with Git, and not
// already in one.
const canInitGit = directory =>
  isOnPath('git') && !git(['rev-parse', '--is-inside-work-tree'], directory);

// Makes the app a Git repository, with what this wrote as its first commit,
// as create-expo-app does. Without a name and an email for Git, the repository
// keeps it uncommitted.
function initGit(directory) {
  if (git(['init', '--quiet'], directory) && git(['add', '--all'], directory)) {
    git(['commit', '--quiet', '-m', 'Initial commit'], directory);
  }
}

function run(command, args, cwd) {
  const result = childProcess.spawnSync(command, args, {cwd, stdio: 'inherit'});
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} failed.`);
  }
}

// Runs a command without showing its output, unless it fails. Without
// waiting, or a spinner wouldn't turn.
function runQuietly(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(command, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', data => (output += data));
    child.stderr.on('data', data => (output += data));
    const finished = problem => {
      if (problem == null) {
        resolve();
      } else {
        reject(new Error(`${output}\n${command} ${args.join(' ')} failed: ${problem}`));
      }
    };
    child.on('error', error => finished(error.message));
    child.on('close', code => finished(code === 0 ? undefined : `it exited with ${code}`));
  });
}

async function main() {
  const parsed = parseArguments(process.argv.slice(2));
  const machine = machineProblem();
  if (machine != null) {
    fail(machine);
  }
  const interactive = !parsed.yes && process.stdin.isTTY === true && process.stdout.isTTY === true;
  if (!interactive && parsed.name == null && !parsed.yes) {
    fail(USAGE);
  }
  // Only here, as scripts and agents need none of it.
  const prompts = interactive ? await import('@clack/prompts') : null;
  if (interactive) {
    prompts.intro(`${styleText('bold', 'React Native GTK')} ${styleText('dim', MANIFEST.version)}`);
  }
  const name = await askName(parsed, prompts);
  const problem = placeProblem(name);
  if (problem != null) {
    fail(problem);
  }
  const {directory, project, displayName: derivedDisplayName} = place(name);
  const options = {
    ...parsed,
    flatpak: parsed.flatpak ?? true,
    displayName: parsed.displayName ?? derivedDisplayName,
    applicationId: parsed.applicationId ?? defaultApplicationId(project),
  };
  const exists = fs.existsSync(directory);
  // Asked of where the app goes before it's there.
  const initsGit = options.git && canInitGit(exists ? directory : process.cwd());
  const before = new Set(exists ? fs.readdirSync(directory) : []);
  removeCreated = () => {
    if (!exists) {
      fs.rmSync(directory, {recursive: true, force: true});
      return;
    }
    for (const file of fs.readdirSync(directory)) {
      if (!before.has(file)) {
        fs.rmSync(path.join(directory, file), {recursive: true, force: true});
      }
    }
  };
  copyTemplate(TEMPLATE_DIR, directory, [
    ['Hello World', options.displayName],
    ['hello-world', project],
    ['org.example.Name', options.applicationId],
    ['0.0.0-react-native-gtk', MANIFEST.version],
  ]);
  writePackageJson(directory, project, options.packages);
  if (!options.flatpak) {
    writeWithoutFlatpak(directory);
  }
  if (options.install) {
    const commands = [
      // With npm, whatever ran this, as an app's Flatpak builds from its
      // package-lock.json.
      ['npm', ['install']],
      ['npx', ['--no-install', 'react-native', 'init-gtk']],
      // So that an editor knows the routes before the app first runs.
      ['npx', ['--no-install', 'generate-route-types']],
    ];
    if (interactive) {
      // One step, as what follows installing is quick.
      const spinner = prompts.spinner();
      spinner.start('Installing dependencies');
      try {
        for (const [command, args] of commands) {
          await runQuietly(command, args, directory);
        }
      } catch (error) {
        spinner.error('Installing dependencies');
        fail(error.message);
      }
      spinner.stop('Installed dependencies');
    } else {
      for (const [command, args] of commands) {
        run(command, args, directory);
      }
    }
  }
  if (initsGit) {
    initGit(directory);
  }

  const inPlace = name === '.';
  const nextSteps = [
    ...(inPlace ? [] : [`cd ${project}`]),
    ...(options.install ? [] : ['npm install', 'npx react-native init-gtk']),
    'npm run gtk',
  ].join('\n  ');
  // What the first run needs that this machine lacks, as Flatpak's SDK is
  // where the app builds.
  const needsFlatpak = options.flatpak && !isOnPath('flatpak') && !isOnPath('flatpak-spawn');
  const notes = [
    ...(needsFlatpak
      ? [`It builds and runs in Flatpak, which isn't installed: see ${FLATPAK_SETUP}.`]
      : []),
    ...(parsed.applicationId == null
      ? [
          `Its application ID is ${options.applicationId}: change it to your own domain ` +
            'before you publish it (app.json and metainfo.xml).',
        ]
      : []),
  ];
  if (interactive) {
    for (const note of notes) {
      prompts.log.info(note);
    }
    prompts.log.info(`Get help on Discord: ${DISCORD}`);
    prompts.note(`  ${nextSteps}`, 'To run it');
    prompts.outro(`${options.displayName} is ready. Have fun!`);
  } else {
    console.log(
      `\nCreated ${inPlace ? directory : project}.\n\n` +
        [...notes, `Get help on Discord: ${DISCORD}`].join('\n') +
        `\n\nTo run it:\n\n  ${nextSteps}`,
    );
  }
}

main();
