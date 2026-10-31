#!/usr/bin/env node
/**
 * `npm create react-native-gtk <name>`: creates a native Linux app, with
 * libadwaita and its navigation, ready to run.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_DIR = path.join(__dirname, 'template');
const USAGE = `Usage: npm create react-native-gtk <name> -- [options]

  <name>                  The app's name, such as MyApp, and its directory

  --application-id=<id>   What the desktop knows the app by, such as
                          org.example.MyApp (default: org.example.<name>)
  --no-install            Doesn't install its dependencies
  --packages=<directory>  Takes @react-native-gtk's packages from tarballs
                          there, to test them before they are published`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parseArguments(args) {
  const options = {install: true};
  for (const arg of args) {
    if (arg === '--no-install') {
      options.install = false;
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
  if (options.name == null) {
    fail(USAGE);
  }
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(options.name)) {
    fail(`${options.name} can't name an app: use letters, digits and _.`);
  }
  options.applicationId ??= `org.example.${options.name}`;
  if (!/^[A-Za-z_-][A-Za-z0-9_-]*(\.[A-Za-z_-][A-Za-z0-9_-]*)+$/.test(options.applicationId)) {
    fail(`${options.applicationId} is no application ID, such as org.example.MyApp.`);
  }
  return options;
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
  manifest.pnpm = {overrides: tarballs};
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

function packageManager() {
  return process.env.npm_config_user_agent?.startsWith('pnpm') ? 'pnpm' : 'npm';
}

function run(command, args, cwd) {
  const result = childProcess.spawnSync(command, args, {cwd, stdio: 'inherit'});
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} failed.`);
  }
}

function main() {
  const options = parseArguments(process.argv.slice(2));
  const directory = path.resolve(options.name);
  if (fs.existsSync(directory)) {
    fail(`${directory} exists already.`);
  }
  const {version} = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'),
  );
  copyTemplate(TEMPLATE_DIR, directory, [
    ['HelloWorld', options.name],
    ['org.example.Name', options.applicationId],
    ['0.0.0-react-native-gtk', version],
  ]);
  if (options.packages != null) {
    useTarballs(directory, options.packages);
  }
  const manager = packageManager();
  if (manager === 'pnpm') {
    // React Native's tooling, Metro included, expects a flat node_modules.
    fs.writeFileSync(path.join(directory, '.npmrc'), 'node-linker=hoisted\n');
  }
  if (options.install) {
    run(manager, ['install'], directory);
    run('npx', ['--no-install', 'react-native', 'init-gtk'], directory);
    // So that an editor knows the routes before the app first runs.
    run('npx', ['--no-install', 'generate-route-types'], directory);
  }
  console.log(`
Created ${options.name}. To run it:

  cd ${options.name}${options.install ? '' : `\n  ${manager} install\n  npx react-native init-gtk`}
  npm run gtk`);
}

main();
