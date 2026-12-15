#!/usr/bin/env node
/**
 * `npm create react-native-gtk <name>`: creates a native Linux app, with
 * libadwaita and its navigation, ready to run.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {styleText} = require('node:util');

const TEMPLATE_DIR = path.join(__dirname, 'template');
const USAGE = `Usage: npm create react-native-gtk [name] -- [options]

In a terminal, it asks for what you don't give it.

  [name]                  The project's name, such as my-app, which names its
                          directory, its package and its executable

  --display-name=<name>   The app's name as people see it, such as My App
                          (default: from the project's name)
  --application-id=<id>   What the desktop knows the app by, such as
                          org.example.MyApp (default: from the project's name)
  --no-flatpak            Builds and ships it with the system's libraries
                          rather than as a Flatpak, as distributions' packages
                          do: for those who know they need it
  -y, --yes               Asks nothing, and takes the defaults
  --no-install            Doesn't install its dependencies
  --packages=<directory>  Takes @react-native-gtk's packages from tarballs
                          there, to test them before they are published`;

const DEFAULT_NAME = 'my-app';
const DISCORD = 'https://discord.gg/uAdxth24wA';

// The app's directory, once this has made it, which wasn't there before.
let createdDirectory = null;

function fail(message) {
  console.error(message);
  // So that trying again finds nothing in the way.
  if (createdDirectory != null) {
    fs.rmSync(createdDirectory, {recursive: true, force: true});
  }
  process.exit(1);
}

// What's wrong with a project's name, or nothing.
function nameProblem(name) {
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(name)
    ? undefined
    : `${name} can't name a project: start with a letter, then use letters, digits, - and _.`;
}

// The words of a project's name: my-app, my_app and MyApp have My and App.
const nameWords = name =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(word => word[0].toUpperCase() + word.slice(1));

// The app's name as people see it, from its project's: My App.
const defaultDisplayName = name => nameWords(name).join(' ');

// The application ID's default, from the project's name: org.example.MyApp,
// as application IDs avoid -.
const defaultApplicationId = name => `org.example.${nameWords(name).join('')}`;

// What's wrong with the app's name as people see it, or nothing.
function displayNameProblem(displayName) {
  return displayName.trim() ? undefined : 'The app needs a name people see.';
}

// What's wrong with an application ID, or nothing.
function applicationIdProblem(applicationId) {
  return /^[A-Za-z_-][A-Za-z0-9_-]*(\.[A-Za-z_-][A-Za-z0-9_-]*)+$/.test(applicationId)
    ? undefined
    : `${applicationId} is no application ID, such as org.example.MyApp.`;
}

function parseArguments(args) {
  const options = {install: true, yes: false};
  for (const arg of args) {
    if (arg === '--no-install') {
      options.install = false;
    } else if (arg === '--no-flatpak') {
      options.flatpak = false;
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

// The mascot and what it says, in the terminal's own blue.
function greeting() {
  const blue = text => styleText('blueBright', text);
  return [
    '',
    blue('   ╭───────╮'),
    `${blue('   │ ᵔ ᴗ ᵔ │')}  ${styleText('bold', 'React Native GTK')}`,
    `${blue('   ╰───────╯')}  Let's make a native Linux app!`,
    '',
  ].join('\n');
}

// Fills in what the arguments left out: asks for it in a terminal, with
// `prompts`, and takes its default without one.
async function complete(options, prompts) {
  const answer = async (given, message, defaultValue, problem, placeholder = defaultValue) => {
    if (given != null) {
      return given;
    }
    if (prompts == null) {
      return defaultValue;
    }
    const value = await prompts.text({
      message,
      placeholder,
      defaultValue,
      validate: text => problem(text || defaultValue),
    });
    if (prompts.isCancel(value)) {
      prompts.cancel('No app this time. See you soon!');
      process.exit(0);
    }
    return value;
  };
  const name = await answer(
    options.name,
    "What's the project's name?",
    DEFAULT_NAME,
    value => nameProblem(value) ?? directoryProblem(value),
  );
  const displayName = (
    await answer(
      options.displayName,
      "What's the app called, as people see it?",
      defaultDisplayName(name),
      displayNameProblem,
    )
  ).trim();
  const defaultId = defaultApplicationId(name);
  const applicationId = await answer(
    options.applicationId,
    "What's its application ID?",
    defaultId,
    applicationIdProblem,
    `${defaultId}, or a reverse domain you own`,
  );
  let flatpak = options.flatpak ?? true;
  if (options.flatpak == null && prompts != null) {
    flatpak = await prompts.select({
      message: 'How does it build and ship?',
      initialValue: true,
      options: [
        {
          value: true,
          label: 'As a Flatpak (recommended)',
          hint: 'the GNOME SDK comes from Flathub, so your system needs only Flatpak',
        },
        {
          value: false,
          label: "With the system's libraries",
          hint:
            "only if you know you need it, as distributions' packages do: needs GTK 4.24 " +
            'or later, libadwaita, Clang and CMake, and compiles the host',
        },
      ],
    });
    if (prompts.isCancel(flatpak)) {
      prompts.cancel('No app this time. See you soon!');
      process.exit(0);
    }
  }
  return {...options, name, displayName, applicationId, flatpak};
}

// What keeps an app from going to the directory of its name, or nothing.
function directoryProblem(name) {
  const directory = path.resolve(name);
  return fs.existsSync(directory) ? `${directory} exists already.` : undefined;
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

function run(command, args, cwd) {
  const result = childProcess.spawnSync(command, args, {cwd, stdio: 'inherit'});
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} failed.`);
  }
}

// As run does, behind a spinner, showing the command's output only if it fails.
// Without waiting, or the spinner wouldn't turn.
function runQuietly(prompts, title, command, args, cwd) {
  const spinner = prompts.spinner();
  spinner.start(title);
  return new Promise(resolve => {
    const child = childProcess.spawn(command, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', data => (output += data));
    child.stderr.on('data', data => (output += data));
    const finished = problem => {
      if (problem == null) {
        spinner.stop(title);
        resolve();
        return;
      }
      spinner.error(title);
      fail(`${output}\n${command} ${args.join(' ')} failed: ${problem}`);
    };
    child.on('error', error => finished(error.message));
    child.on('close', code => finished(code === 0 ? undefined : `it exited with ${code}`));
  });
}

async function main() {
  const parsed = parseArguments(process.argv.slice(2));
  const interactive = !parsed.yes && process.stdin.isTTY === true && process.stdout.isTTY === true;
  if (!interactive && parsed.name == null && !parsed.yes) {
    fail(USAGE);
  }
  // Only here, as scripts and agents need none of it.
  const prompts = interactive ? await import('@clack/prompts') : null;
  if (interactive) {
    console.log(greeting());
    prompts.intro('New app');
  }
  const options = await complete(parsed, prompts);
  const directory = path.resolve(options.name);
  const problem = directoryProblem(options.name);
  if (problem != null) {
    fail(problem);
  }
  const {version} = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  createdDirectory = directory;
  copyTemplate(TEMPLATE_DIR, directory, [
    ['Hello World', options.displayName],
    ['hello-world', options.name],
    ['org.example.Name', options.applicationId],
    ['0.0.0-react-native-gtk', version],
  ]);
  writePackageJson(directory, options.name, options.packages);
  if (!options.flatpak) {
    writeWithoutFlatpak(directory);
  }
  if (options.install) {
    const steps = [
      // With npm, whatever ran this, as an app's Flatpak builds from its
      // package-lock.json.
      ['Installing its dependencies', 'npm', ['install']],
      ['Setting it up for GTK', 'npx', ['--no-install', 'react-native', 'init-gtk']],
      // So that an editor knows the routes before the app first runs.
      ['Finding its routes', 'npx', ['--no-install', 'generate-route-types']],
    ];
    for (const [title, command, args] of steps) {
      if (interactive) {
        await runQuietly(prompts, title, command, args, directory);
      } else {
        run(command, args, directory);
      }
    }
  }
  const nextSteps = `cd ${options.name}${
    options.install ? '' : '\n  npm install\n  npx react-native init-gtk'
  }\n  npm run gtk`;
  if (interactive) {
    prompts.note(`  ${nextSteps}`, 'To run it');
    prompts.log.info(`Get help on Discord: ${DISCORD}`);
    prompts.outro(`${options.displayName} is ready. Have fun!`);
  } else {
    console.log(
      `\nCreated ${options.name}. To run it:\n\n  ${nextSteps}\n\nGet help on Discord: ${DISCORD}`,
    );
  }
}

main();
