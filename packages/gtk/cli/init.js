/**
 * `react-native init-gtk`: sets an app up for GTK, which has no native project
 * of its own, as the platform builds it from its app.json: gives it the
 * application ID its Flatpak needs, a metainfo to start from, which software
 * stores list it by, and React Native GTK's section of its AGENTS.md
 * (agentsSection.js).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {writeAgentsSection} = require('./agentsSection');
const {DEFAULT_VERSION, EXECUTABLE_NAME, nameOf, readApp} = require('./config');
const {fail} = require('./fail');

// The metainfo an app starts from, with @KEY@s for what it's made of.
const METAINFO_TEMPLATE = path.join(__dirname, '..', 'template', 'metainfo.xml');

// The file init-gtk writes the metainfo to, relative to the app.
const METAINFO_FILE = 'metainfo.xml';

/**
 * Text in XML, escaped.
 *
 * @param {string} value
 */
function xmlText(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// The application ID of an app that came without one, from its name's words.
function defaultApplicationId(name) {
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
  return `org.example.${element}`;
}

// The app's metainfo to start from, which is the app's own from then on: what
// app.json and package.json say, and the rest for the app to write.
function startingMetainfo(appJson, packageJson, name, applicationId) {
  const values = {
    APPLICATION_ID: applicationId,
    NAME: xmlText(appJson.displayName ?? name),
    VERSION: xmlText(appJson.version ?? DEFAULT_VERSION),
    DATE: new Date().toISOString().slice(0, 10),
    // Whoever owns the application ID's domain: org.example's.
    DEVELOPER_ID: applicationId.split('.').slice(0, -1).join('.'),
    HOMEPAGE: xmlText(
      typeof packageJson.homepage === 'string' ? packageJson.homepage : 'https://example.org',
    ),
    PROJECT_LICENSE:
      typeof packageJson.license === 'string'
        ? `\n  <project_license>${xmlText(packageJson.license)}</project_license>`
        : '',
  };
  return fs
    .readFileSync(METAINFO_TEMPLATE, 'utf8')
    .replace(/@([A-Z_]+)@/g, (_, key) => values[key]);
}

// Gives an app what it came without: the application ID its Flatpak needs,
// and a metainfo, with the categories a metainfo needs.
function completeAppJson(root, app, name) {
  const {appJsonPath, packageJson} = app;
  const appJson = fs.existsSync(appJsonPath) ? app.appJson : {name};
  const gtk = {...appJson.gtk};
  if (gtk.applicationId == null) {
    gtk.applicationId = defaultApplicationId(name);
    console.log(
      `Set gtk.applicationId in app.json to ${gtk.applicationId}: change it to your own.`,
    );
  }
  if (gtk.metainfo == null) {
    const metainfo = path.join(root, METAINFO_FILE);
    if (fs.existsSync(metainfo)) {
      console.log(`${METAINFO_FILE} is there already: name it in app.json's gtk.metainfo.`);
    } else {
      fs.writeFileSync(metainfo, startingMetainfo(appJson, packageJson, name, gtk.applicationId));
      gtk.metainfo = `./${METAINFO_FILE}`;
      console.log(
        `Wrote ${METAINFO_FILE}, what software stores list the app by: write its summary, ` +
          'description and developer.',
      );
      // Where launchers list it, which a metainfo needs, as Flathub checks.
      if (gtk.categories == null) {
        gtk.categories = ['Utility'];
        console.log(
          'Set gtk.categories in app.json to ["Utility"]: change them to where the app belongs.',
        );
      }
    }
  }
  if (JSON.stringify(gtk) !== JSON.stringify(appJson.gtk)) {
    appJson.gtk = gtk;
    fs.writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);
  }
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 */
function init(_argv, ctx) {
  const app = readApp(ctx.root);
  const name = nameOf(app);
  if (!EXECUTABLE_NAME.test(name)) {
    fail(`${name} cannot name an executable.`);
  }
  completeAppJson(ctx.root, app, name);
  for (const change of writeAgentsSection(ctx.root)) {
    console.log(`${change}.`);
  }
  console.log('Run the app with `npx react-native run-gtk`.');
}

module.exports = {
  name: 'init-gtk',
  description:
    "Sets the app up for GTK: its application ID and its metainfo, if it has none, and React Native GTK's section of AGENTS.md.",
  func: init,
};
