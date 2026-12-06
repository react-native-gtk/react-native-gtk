/**
 * `react-native init-gtk`: sets an app up for GTK, which has no native project
 * of its own, as the platform builds it from its app.json: gives it the
 * application ID its Flatpak needs, and React Native GTK's section of its
 * AGENTS.md (agentsSection.js).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {writeAgentsSection} = require('./agentsSection');
const {EXECUTABLE_NAME, appName} = require('./config');
const {fail} = require('./fail');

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
  const name = appName(ctx.root);
  if (!EXECUTABLE_NAME.test(name)) {
    fail(`${name} cannot name an executable.`);
  }
  ensureApplicationId(ctx.root, name);
  for (const change of writeAgentsSection(ctx.root)) {
    console.log(`${change}.`);
  }
  console.log('Run the app with `npx react-native run-gtk`.');
}

module.exports = {
  name: 'init-gtk',
  description:
    "Sets the app up for GTK: its application ID, if it has none, and React Native GTK's section of AGENTS.md.",
  func: init,
};
