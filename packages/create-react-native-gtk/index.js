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

  [name]                  The app's name, such as MyApp, and its directory

  --application-id=<id>   What the desktop knows the app by, such as
                          org.example.MyApp (default: org.example.<name>)
  -y, --yes               Asks nothing, and takes the defaults
  --no-install            Doesn't install its dependencies
  --packages=<directory>  Takes @react-native-gtk's packages from tarballs
                          there, to test them before they are published`;

const DEFAULT_NAME = 'MyApp';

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

// What's wrong with a name, or nothing.
function nameProblem(name) {
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(name)
    ? undefined
    : `${name} can't name an app: use letters, digits and _.`;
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
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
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
    (options.applicationId != null
      ? applicationIdProblem(options.applicationId)
      : undefined);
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

// Asks for what the arguments left out, in the terminal.
async function ask(prompts, options) {
  const answer = async question => {
    const value = await question;
    if (prompts.isCancel(value)) {
      prompts.cancel('No app this time. See you soon!');
      process.exit(0);
    }
    return value;
  };
  const name =
    options.name ??
    (await answer(
      prompts.text({
        message: 'What is your app called?',
        placeholder: DEFAULT_NAME,
        defaultValue: DEFAULT_NAME,
        validate: value =>
          value
            ? (nameProblem(value) ?? directoryProblem(value))
            : directoryProblem(DEFAULT_NAME),
      }),
    ));
  const defaultId = `org.example.${name}`;
  const applicationId =
    options.applicationId ??
    (await answer(
      prompts.text({
        message: "What's its application ID?",
        placeholder: `${defaultId}, or a reverse domain you own`,
        defaultValue: defaultId,
        validate: value => (value ? applicationIdProblem(value) : undefined),
      }),
    ));
  return {...options, name, applicationId};
}

// What keeps an app from going to the directory of its name, or nothing.
function directoryProblem(name) {
  const directory = path.resolve(name);
  return fs.existsSync(directory) ? `${directory} exists already.` : undefined;
}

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
      for (const [placeholder, value] of replacements) {
        content = content.replaceAll(placeholder, value);
      }
      fs.writeFileSync(target, content);
    }
  }
}

// Installs @react-native-gtk's packages from tarballs.
function useTarballs(directory, packagesDir) {
  const file = path.join(directory, 'package.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  const tarballs = {};
  for (const tarball of fs.readdirSync(packagesDir)) {
    const name = tarball.match(/^react-native-gtk-(.+)-\d+\.\d+\.\d+.*\.tgz$/)?.[1];
    if (name != null) {
      tarballs[`@react-native-gtk/${name}`] = `file:${path.join(packagesDir, tarball)}`;
    }
  }
  // All directly, as what's unpublished isn't found as a dependency's.
  Object.assign(manifest.dependencies, tarballs);
  manifest.overrides = tarballs;
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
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
    child.on('close', code =>
      finished(code === 0 ? undefined : `it exited with ${code}`),
    );
  });
}

async function main() {
  const parsed = parseArguments(process.argv.slice(2));
  const interactive =
    !parsed.yes && process.stdin.isTTY === true && process.stdout.isTTY === true;
  if (!interactive && parsed.name == null && !parsed.yes) {
    fail(USAGE);
  }
  // Only here, as scripts and agents need none of it.
  const prompts = interactive ? await import('@clack/prompts') : null;
  if (interactive) {
    console.log(greeting());
    prompts.intro('New app');
  }
  const options = interactive
    ? await ask(prompts, parsed)
    : {
        ...parsed,
        name: parsed.name ?? DEFAULT_NAME,
        applicationId:
          parsed.applicationId ?? `org.example.${parsed.name ?? DEFAULT_NAME}`,
      };
  const directory = path.resolve(options.name);
  const problem = directoryProblem(options.name);
  if (problem != null) {
    fail(problem);
  }
  const {version} = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'),
  );
  createdDirectory = directory;
  copyTemplate(TEMPLATE_DIR, directory, [
    ['HelloWorld', options.name],
    // Its package's name, which npm wants in lower case.
    ['helloworld', options.name.toLowerCase()],
    ['org.example.Name', options.applicationId],
    ['0.0.0-react-native-gtk', version],
  ]);
  if (options.packages != null) {
    useTarballs(directory, options.packages);
  }
  if (options.install) {
    const steps = [
      // With npm, whatever ran this, as an app's Flatpak builds from its
      // package-lock.json.
      ['Installing its dependencies', 'npm', ['install']],
      [
        'Adding its GTK project',
        'npx',
        ['--no-install', 'react-native', 'init-gtk'],
      ],
      // So that an editor knows the routes before the app first runs.
      [
        'Finding its routes',
        'npx',
        ['--no-install', 'generate-route-types'],
      ],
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
    prompts.outro(`${options.name} is ready. Have fun!`);
  } else {
    console.log(`\nCreated ${options.name}. To run it:\n\n  ${nextSteps}`);
  }
}

main();
