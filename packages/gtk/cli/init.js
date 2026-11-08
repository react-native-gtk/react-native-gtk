/**
 * `react-native init-gtk`: adds the gtk/ native project to an app, from the
 * template, as React Native's app template has android/ and ios/, and React
 * Native GTK's section of its AGENTS.md (agentsSection.js).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {writeAgentsSection} = require('./agentsSection');
const {appName} = require('./config');
const {fail} = require('./fail');

const TEMPLATE_DIR = path.join(__dirname, '..', 'template', 'gtk');
// The template's name for the app, which init-gtk replaces.
const PLACEHOLDER = 'hello-world';

// Gives an app that came without one the application ID its Flatpak needs.
function ensureApplicationId(root, name) {
  const file = path.join(root, 'app.json');
  const appJson = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {name};
  if (appJson.gtk?.applicationId != null) {
    return;
  }
  // The name's words, as npm create react-native-gtk makes it: my-app gives
  // MyApp, as application IDs avoid -.
  const element =
    name
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .split(/[^A-Za-z0-9]+/)
      .filter(Boolean)
      .map(word => word[0].toUpperCase() + word.slice(1))
      .join('')
      .replace(/^(?=\d)/, '_') || 'App';
  const applicationId = `org.example.${element}`;
  appJson.gtk = {...appJson.gtk, applicationId};
  fs.writeFileSync(file, `${JSON.stringify(appJson, null, 2)}\n`);
  console.log(`Set gtk.applicationId in app.json to ${applicationId}: change it to your own.`);
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 */
function init(_argv, ctx) {
  const targetDir = path.join(ctx.root, 'gtk');
  if (fs.existsSync(targetDir)) {
    fail(`${targetDir} exists already.`);
  }
  const name = appName(ctx.root);
  if (!/^[A-Za-z0-9_.+-]+$/.test(name)) {
    fail(`${name} cannot name an executable.`);
  }
  fs.mkdirSync(targetDir);
  for (const file of fs.readdirSync(TEMPLATE_DIR)) {
    const content = fs.readFileSync(path.join(TEMPLATE_DIR, file), 'utf8');
    fs.writeFileSync(path.join(targetDir, file), content.replaceAll(PLACEHOLDER, name));
  }
  ensureApplicationId(ctx.root, name);
  for (const change of writeAgentsSection(ctx.root)) {
    console.log(`${change}.`);
  }
  console.log(`Added ${targetDir}. Run the app with \`npx react-native run-gtk\`.`);
}

module.exports = {
  name: 'init-gtk',
  description:
    "Adds the gtk/ native project to the app, from React Native GTK's template, and React Native GTK's section of AGENTS.md.",
  func: init,
};
