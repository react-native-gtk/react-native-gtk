/**
 * The CLI's view of the `gtk` platform: the app, as its app.json describes
 * it, and what each native package links.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {fail} = require('./fail');

// What GApplication accepts as an application ID: two or more elements,
// separated by dots, none starting with a digit.
const APPLICATION_ID = /^[A-Za-z_-][A-Za-z0-9_-]*(\.[A-Za-z_-][A-Za-z0-9_-]*)+$/;

// A URI scheme, as RFC 3986 has them, in lowercase, as the desktop matches
// x-scheme-handler/<scheme>.
const SCHEME = /^[a-z][a-z0-9+.-]*$/;

// A MIME type, such as text/plain.
const MIME_TYPE = /^[A-Za-z0-9][\w.+-]*\/[A-Za-z0-9][\w.+-]*$/;

// A category of the Desktop Menu Specification's, such as Utility or
// AudioVideo.
const CATEGORY = /^[A-Za-z0-9-]+$/;

// Where launchers list an app without categories of its own.
const DEFAULT_CATEGORIES = ['Utility'];

// An app's version until its app.json gives one.
const DEFAULT_VERSION = '0.1.0';

// What names the app's executable.
const EXECUTABLE_NAME = /^[A-Za-z0-9_.+-]+$/;

// The sizes app.json's `gtk.window` may give, in logical pixels.
const WINDOW_SIZES = ['width', 'height', 'minimumWidth', 'minimumHeight'];

// The app's name, which its executable has: its app.json's, or its package's.
function appName(projectRoot) {
  const appJson = path.join(projectRoot, 'app.json');
  if (fs.existsSync(appJson)) {
    const {name} = JSON.parse(fs.readFileSync(appJson, 'utf8'));
    if (typeof name === 'string') {
      return name;
    }
  }
  return JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).name;
}

// The file the app starts from, relative to its root: its package.json's
// `main`, a file there, as npm reads it, or a package's, as Expo's apps have
// expo-router/entry, or index.js, as React Native's apps have.
function appEntry(projectRoot) {
  const {main} = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  if (main == null) {
    return 'index.js';
  }
  for (const request of [path.resolve(projectRoot, main), main]) {
    try {
      return path.relative(projectRoot, require.resolve(request, {paths: [projectRoot]}));
    } catch {
      // Then as a package's.
    }
  }
  fail(`${projectRoot}/package.json: its main, ${main}, is no file.`);
}

/**
 * The app, as its app.json and package.json describe it, for its build:
 *
 *   {"name": "MyApp", "displayName": "My App", "version": "1.0.0",
 *    "gtk": {"applicationId": "org.example.MyApp",
 *            "window": {"width": 800, "height": 600,
 *                       "minimumWidth": 360, "minimumHeight": 294},
 *            "newWindow": true,
 *            "schemes": ["myapp"], "mimeTypes": ["text/markdown"],
 *            "icon": "./assets/icon.svg", "categories": ["Office"],
 *            "summary": "Write notes", "description": ["..."],
 *            "metainfo": "./metainfo.xml",
 *            "flatpak": {"finishArgs": ["--share=network"]}}}
 *
 * Every app the platform is a dependency of is one: the platform builds it
 * (host/app), with no native project of the app's own.
 *
 * @param {string} projectRoot
 */
function projectConfig(projectRoot) {
  const appJsonPath = path.join(projectRoot, 'app.json');
  const appJson = fs.existsSync(appJsonPath)
    ? JSON.parse(fs.readFileSync(appJsonPath, 'utf8'))
    : {};
  const packageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  const name = appName(projectRoot);
  if (!EXECUTABLE_NAME.test(name)) {
    fail(`${appJsonPath}: the app's name, ${name}, cannot name an executable.`);
  }
  const applicationId = appJson.gtk?.applicationId ?? null;
  if (applicationId != null && !APPLICATION_ID.test(applicationId)) {
    fail(`${appJsonPath}: ${applicationId} is no application ID, such as ` + 'org.example.MyApp.');
  }
  const flatpak = appJson.gtk?.flatpak ?? {};
  for (const [key, value] of Object.entries(flatpak)) {
    if (key !== 'finishArgs') {
      fail(`${appJsonPath}: gtk.flatpak has ${key}, which isn't finishArgs.`);
    }
    if (!Array.isArray(value) || value.some(arg => typeof arg !== 'string')) {
      fail(`${appJsonPath}: gtk.flatpak.finishArgs is no list of strings.`);
    }
  }
  const window = appJson.gtk?.window ?? {};
  for (const [key, value] of Object.entries(window)) {
    if (!WINDOW_SIZES.includes(key)) {
      fail(
        `${appJsonPath}: gtk.window has ${key}, which is none of ` + `${WINDOW_SIZES.join(', ')}.`,
      );
    }
    if (!Number.isInteger(value) || value <= 0) {
      fail(
        `${appJsonPath}: gtk.window.${key} is ${JSON.stringify(value)}, ` +
          'not a number of pixels.',
      );
    }
  }
  // The component GNOME Shell's "New Window" opens: a registered one's name,
  // or the app's with true.
  const newWindow = appJson.gtk?.newWindow ?? null;
  if (
    newWindow != null &&
    newWindow !== true &&
    (typeof newWindow !== 'string' || newWindow === '')
  ) {
    fail(
      `${appJsonPath}: gtk.newWindow is ${JSON.stringify(newWindow)}, not true or the name ` +
        'of a component the app registers.',
    );
  }
  const schemes = stringList(
    appJsonPath,
    appJson.gtk,
    'schemes',
    SCHEME,
    'a scheme, such as myapp',
  );
  const mimeTypes = stringList(
    appJsonPath,
    appJson.gtk,
    'mimeTypes',
    MIME_TYPE,
    'a MIME type, such as text/markdown',
  );
  const categories =
    appJson.gtk?.categories == null
      ? DEFAULT_CATEGORIES
      : stringList(
          appJsonPath,
          appJson.gtk,
          'categories',
          CATEGORY,
          "a category of the Desktop Menu Specification's, such as Utility",
        );
  return {
    name,
    displayName: appJson.displayName ?? null,
    entry: appEntry(projectRoot),
    applicationId,
    version: appJson.version ?? DEFAULT_VERSION,
    window,
    newWindow,
    flatpak,
    schemes,
    mimeTypes,
    categories,
    icon: appFile(projectRoot, appJsonPath, appJson.gtk, 'icon', '.svg'),
    metainfo: metainfo(projectRoot, appJsonPath, appJson.gtk, packageJson),
  };
}

// The file app.json's `gtk.<key>` names, relative to the app, which must exist
// and end with `extension`, as an absolute path, or null.
function appFile(projectRoot, appJsonPath, gtk, key, extension) {
  const file = gtk?.[key];
  if (file == null) {
    return null;
  }
  if (typeof file !== 'string' || !file.endsWith(extension)) {
    fail(
      `${appJsonPath}: gtk.${key} is ${JSON.stringify(file)}, not a path to a ${extension} file.`,
    );
  }
  const absolute = path.resolve(projectRoot, file);
  if (!fs.existsSync(absolute)) {
    fail(`${appJsonPath}: gtk.${key} is ${file}, which doesn't exist.`);
  }
  return absolute;
}

/**
 * What the app's metainfo is, which software stores list it by: the app's own
 * file (`gtk.metainfo`), or what it is made of (`gtk.summary`,
 * `gtk.description`, and package.json's `homepage` and `license`), or null for
 * none. Made, it needs a summary, a description and a homepage, as AppStream's
 * validator requires them; an app without a summary or a description has none.
 */
function metainfo(projectRoot, appJsonPath, gtk, packageJson) {
  const file = appFile(projectRoot, appJsonPath, gtk, 'metainfo', '.xml');
  if (file != null) {
    if (gtk?.summary != null || gtk?.description != null) {
      fail(
        `${appJsonPath}: gtk.metainfo is the app's metainfo, which gtk.summary and ` +
          'gtk.description would make: give one or the other.',
      );
    }
    return {file};
  }
  if (gtk?.summary == null && gtk?.description == null) {
    return null;
  }
  const parts = {
    'gtk.summary': gtk.summary,
    'gtk.description': gtk.description,
    "package.json's homepage": packageJson.homepage,
  };
  const missing = Object.keys(parts).filter(key => parts[key] == null);
  if (missing.length > 0) {
    fail(
      `${appJsonPath}: the app's metainfo needs ${missing.join(' and ')}, with ` +
        `${Object.keys(parts)
          .filter(key => parts[key] != null)
          .join(' and ')}.`,
    );
  }
  if (typeof gtk.summary !== 'string' || gtk.summary === '') {
    fail(`${appJsonPath}: gtk.summary is no text.`);
  }
  const {description} = gtk;
  if (
    !Array.isArray(description) ||
    description.length === 0 ||
    description.some(paragraph => typeof paragraph !== 'string' || paragraph === '')
  ) {
    fail(`${appJsonPath}: gtk.description is no list of paragraphs.`);
  }
  if (typeof packageJson.homepage !== 'string') {
    fail(`${path.join(projectRoot, 'package.json')}: homepage is no URL.`);
  }
  return {
    summary: gtk.summary,
    description,
    homepage: packageJson.homepage,
    license: typeof packageJson.license === 'string' ? packageJson.license : null,
  };
}

// app.json's `gtk.<key>`, a list of strings that each match `pattern`, or
// none.
function stringList(appJsonPath, gtk, key, pattern, what) {
  const list = gtk?.[key] ?? [];
  if (!Array.isArray(list)) {
    fail(`${appJsonPath}: gtk.${key} is no list.`);
  }
  for (const each of list) {
    if (typeof each !== 'string' || !pattern.test(each)) {
      fail(`${appJsonPath}: gtk.${key} has ${JSON.stringify(each)}, which isn't ${what}.`);
    }
  }
  return list;
}

// A Flatpak module's source, which must build the same each time, with its local
// files found from the package, as the manifest is elsewhere.
function flatpakSource(root, source) {
  const pinned = source.type === 'git' ? source.commit : (source.sha256 ?? source.sha512);
  if (source.url != null && pinned == null) {
    fail(
      `${root}/react-native.config.js: the Flatpak source ${source.url} must be pinned, ` +
        `with ${source.type === 'git' ? 'a commit' : 'a sha256 or sha512'}.`,
    );
  }
  return {
    ...source,
    ...(source.path != null && {path: path.resolve(root, source.path)}),
    ...(source.paths != null && {
      paths: source.paths.map(file => path.resolve(root, file)),
    }),
  };
}

/**
 * What a native package needs of the app's Flatpak. flatpak-builder says what's
 * wrong with a module, other than a source that isn't pinned.
 *
 * @param {string} root
 * @param {{modules?: any[], finishArgs?: string[]}} flatpak
 */
function packageFlatpak(root, {modules = [], finishArgs = []}) {
  return {
    modules: modules.map(module => {
      if (module.modules != null) {
        fail(
          `${root}/react-native.config.js: list the Flatpak module ${module.name}'s modules next to it.`,
        );
      }
      return {
        ...module,
        sources: (module.sources ?? []).map(source => flatpakSource(root, source)),
      };
    }),
    finishArgs,
  };
}

/**
 * What a native package links into apps, from its react-native.config.js:
 *
 *   dependency: {platforms: {gtk: {
 *     cmakeTarget: 'rngtk::adwaita',
 *     packageHeader: 'rngtk-adwaita/AdwaitaPackage.h',
 *     packageFactory: 'rngtk::adwaita::createPackage',
 *     flatpak: {
 *       modules: [{name: 'library', buildsystem: 'cmake-ninja', sources: [...]}],
 *       finishArgs: ['--socket=pulseaudio'],
 *     },
 *   }}}
 *
 * `sourceDir`, `gtk` by default, holds its CMakeLists.txt, which defines
 * `cmakeTarget`; `packageFactory`, declared in `packageHeader`, returns its
 * rngtk::Package. Its codegenConfig in package.json is generated, as on
 * Android. Dependencies without that configuration link nothing. `flatpak` is
 * what the package needs of the app's Flatpak.
 *
 * @param {string} root
 * @param {{
 *   sourceDir?: string,
 *   cmakeTarget?: string,
 *   packageHeader?: string,
 *   packageFactory?: string,
 *   flatpak?: {modules?: object[], finishArgs?: string[]},
 * } | void} params
 */
function dependencyConfig(root, params) {
  if (params == null) {
    return null;
  }
  const missing = ['cmakeTarget', 'packageHeader', 'packageFactory'].filter(
    key => typeof params[key] !== 'string',
  );
  if (missing.length > 0) {
    fail(
      `${root}/react-native.config.js sets dependency.platforms.gtk ` +
        `without ${missing.join(', ')}.`,
    );
  }
  const sourceDir = path.join(root, params.sourceDir ?? 'gtk');
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  return {
    sourceDir,
    cmakeTarget: params.cmakeTarget,
    packageHeader: params.packageHeader,
    packageFactory: params.packageFactory,
    codegenConfig: packageJson.codegenConfig ?? null,
    flatpak: packageFlatpak(root, params.flatpak ?? {}),
  };
}

/**
 * The app's project, for a command that builds it in Flatpak, which needs its
 * application ID.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 */
function flatpakProject(ctx) {
  const project = ctx.project.gtk;
  if (project.applicationId == null) {
    fail("A Flatpak needs an application ID: set app.json's gtk.applicationId.");
  }
  return project;
}

module.exports = {EXECUTABLE_NAME, appName, projectConfig, dependencyConfig, flatpakProject};
