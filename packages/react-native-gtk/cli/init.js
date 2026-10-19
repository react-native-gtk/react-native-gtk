/**
 * `react-native init-gtk`: adds the gtk/ native project to an app, from the
 * template, as React Native's app template has android/ and ios/.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_DIR = path.join(__dirname, '..', 'template', 'gtk');
// The template's name for the app, which init-gtk replaces.
const PLACEHOLDER = 'HelloWorld';

// The executable's name: the app's name in app.json, or its package's.
function appName(root) {
  const appJson = path.join(root, 'app.json');
  if (fs.existsSync(appJson)) {
    const {name} = JSON.parse(fs.readFileSync(appJson, 'utf8'));
    if (typeof name === 'string') {
      return name;
    }
  }
  return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    .name;
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 */
function init(_argv, ctx) {
  const targetDir = path.join(ctx.root, 'gtk');
  if (fs.existsSync(targetDir)) {
    throw new Error(`${targetDir} exists already.`);
  }
  const name = appName(ctx.root);
  if (!/^[A-Za-z0-9_.+-]+$/.test(name)) {
    throw new Error(`${name} cannot name an executable.`);
  }
  fs.mkdirSync(targetDir);
  for (const file of fs.readdirSync(TEMPLATE_DIR)) {
    const content = fs.readFileSync(path.join(TEMPLATE_DIR, file), 'utf8');
    fs.writeFileSync(
      path.join(targetDir, file),
      content.replaceAll(PLACEHOLDER, name),
    );
  }
  console.log(
    `Added ${targetDir}. Build it with CMake, as its CMakeLists.txt says.`,
  );
}

module.exports = {
  name: 'init-gtk',
  description:
    "Adds the gtk/ native project to the app, from React Native GTK's template.",
  func: init,
};
