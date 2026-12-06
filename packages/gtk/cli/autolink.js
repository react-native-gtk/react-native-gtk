/**
 * `react-native autolink-gtk`: links an app's native packages into its
 * native project, as React Native's autolinking does on Android. The app's
 * CMakeLists.txt runs it when it is configured, and includes what it writes:
 *
 * - autolinking.cmake: the host, rngtk_add_app, each package's codegen library
 *   and CMake project, RNGTK_LINKED_LIBRARIES and RNGTK_LINKED_SOURCES for the app's
 *   executable, and RNGTK_APPLICATION_ID, RNGTK_APP_TITLE, RNGTK_SINGLE_MAIN_WINDOW
 *   and RNGTK_MIME_TYPES for its launcher, RNGTK_APP_VERSION for its metainfo, and RNGTK_METRO_CONFIG for
 *   its bundle;
 * - LinkedApp.h and LinkedApp.cpp: linkedApp(), the app as its app.json
 *   describes it, with its packages' rngtk::Package objects;
 * - codegen/<library>: each package's codegen output, generated as on
 *   Android, whose C++ the platform uses.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {generateSpecs, writeIfChanged} = require('./codegen');
const {fail} = require('./fail');
const {defaultMetroConfig} = require('./metroConfig');

const HOST_DIR = path.join(__dirname, '..', 'host');

// An app's version until its app.json gives one.
const DEFAULT_VERSION = '0.1.0';

const HEADER = 'Written by `react-native autolink-gtk`. Do not edit.';

function cmakePath(file) {
  return JSON.stringify(file.split(path.sep).join('/'));
}

/**
 * What sets the window's sizes app.json gives, leaving App's defaults for
 * the rest.
 *
 * @param {Record<string, number>} window
 */
function windowSizeLines(window) {
  const fields = {
    width: 'windowSize.width',
    height: 'windowSize.height',
    minimumWidth: 'minimumWindowSize.width',
    minimumHeight: 'minimumWindowSize.height',
  };
  return Object.entries(fields)
    .filter(([key]) => window[key] != null)
    .map(([key, field]) => `  app.${field} = ${window[key]};`);
}

// The files under `dir` that codegen reads.
function sourceFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : sourceFiles(file);
    }
    return /\.(js|jsx|ts|tsx)$/.test(entry.name) ? [file] : [];
  });
}

/**
 * The files of a package that decide what autolinking writes, so that it runs
 * again when they change, as Android's autolinking declares its inputs.
 */
function packageInputs({dependency, gtk}) {
  const config = path.join(dependency.root, 'react-native.config.js');
  return [
    path.join(dependency.root, 'package.json'),
    ...(fs.existsSync(config) ? [config] : []),
    ...(gtk.codegenConfig != null
      ? sourceFiles(path.join(dependency.root, gtk.codegenConfig.jsSrcsDir ?? '.'))
      : []),
  ];
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: string}} args
 */
async function autolink(_argv, ctx, args) {
  if (args.output == null) {
    fail('autolink-gtk needs --output, where to write.');
  }
  const outputDir = path.resolve(args.output);
  const project = ctx.project.gtk ?? {};
  const packages = Object.values(ctx.dependencies)
    .map(dependency => ({dependency, gtk: dependency.platforms.gtk}))
    .filter(({gtk}) => gtk != null)
    .sort((a, b) => a.dependency.name.localeCompare(b.dependency.name));

  const cmake = [
    `# ${HEADER}`,
    '',
    '# The host, unless the build already has it: prebuilt, as a build in the SDK',
    '# asks with RNGTK_PREBUILT_DIR, or compiled.',
    'if(NOT TARGET rngtk::host)',
    '  if(RNGTK_PREBUILT_DIR)',
    `    include(${cmakePath(path.join(HOST_DIR, 'cmake/PrebuiltHost.cmake'))})`,
    '  else()',
    `    add_subdirectory(${cmakePath(HOST_DIR)} rngtk-host)`,
    '  endif()',
    'endif()',
    `include(${cmakePath(path.join(HOST_DIR, 'cmake/App.cmake'))})`,
  ];
  for (const [index, {dependency, gtk}] of packages.entries()) {
    cmake.push('', `# ${dependency.name}`);
    if (gtk.codegenConfig != null) {
      const codegenDir = generateSpecs(
        dependency.root,
        gtk.codegenConfig,
        ctx.reactNativePath,
        path.join(outputDir, 'codegen', gtk.codegenConfig.name),
      );
      cmake.push(
        `if(NOT TARGET react_codegen_${gtk.codegenConfig.name})`,
        `  rngtk_add_codegen_library(${gtk.codegenConfig.name} ${cmakePath(codegenDir)})`,
        'endif()',
      );
    }
    cmake.push(
      `if(NOT TARGET ${gtk.cmakeTarget})`,
      `  add_subdirectory(${cmakePath(gtk.sourceDir)} packages/${index})`,
      'endif()',
    );
  }
  const appConfig = path.join(ctx.root, 'react-native.config.js');
  cmake.push(
    '',
    '# What this file depends on: autolinking runs again when it changes.',
    'set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS',
    ...[...(fs.existsSync(appConfig) ? [appConfig] : []), ...packages.flatMap(packageInputs)].map(
      file => `  ${cmakePath(file)}`,
    ),
    ')',
    '',
    'set(RNGTK_LINKED_LIBRARIES',
    ...packages.map(({gtk}) => `  ${gtk.cmakeTarget}`),
    ')',
    `set(RNGTK_LINKED_SOURCES ${cmakePath(path.join(outputDir, 'LinkedApp.cpp'))})`,
    `set(RNGTK_LINKED_INCLUDE_DIR ${cmakePath(outputDir)})`,
    '',
    "# The app's application ID, or empty for none, and its name for people,",
    '# which its launcher shows.',
    `set(RNGTK_APPLICATION_ID ${JSON.stringify(project.applicationId ?? '')})`,
    `set(RNGTK_APP_TITLE ${JSON.stringify(project.displayName ?? project.name ?? '')})`,
    '# Whether the app has a single main window, without the "New Window" GNOME',
    "# Shell offers (app.json's gtk.newWindow), which its launcher declares.",
    `set(RNGTK_SINGLE_MAIN_WINDOW ${project.newWindow == null ? 'true' : 'false'})`,
    '# What the app opens, which its launcher declares: its MIME types, and its',
    '# URL schemes as x-scheme-handler/<scheme>.',
    `set(RNGTK_MIME_TYPES ${JSON.stringify(
      [
        ...(project.mimeTypes ?? []),
        ...(project.schemes ?? []).map(scheme => `x-scheme-handler/${scheme}`),
      ]
        .map(type => `${type};`)
        .join(''),
    )})`,
    "# The app's version, which its metainfo gives.",
    `set(RNGTK_APP_VERSION ${JSON.stringify(project.version ?? DEFAULT_VERSION)})`,
    "# The file the app's bundle starts from, relative to the app.",
    `set(RNGTK_APP_ENTRY ${JSON.stringify(project.entry)})`,
    '# The Metro config the bundle is built with, for an app without one of its',
    '# own, or empty.',
    `set(RNGTK_METRO_CONFIG ${cmakePath((await defaultMetroConfig(ctx.root)) ?? '')})`,
    '',
  );
  writeIfChanged(path.join(outputDir, 'autolinking.cmake'), cmake.join('\n'));

  writeIfChanged(
    path.join(outputDir, 'LinkedApp.h'),
    [
      `// ${HEADER}`,
      '',
      '#pragma once',
      '',
      '#include <rngtk/Host.h>',
      '',
      'namespace rngtk {',
      '',
      '// The app, as its app.json describes it, with its native packages, in',
      '// the order they are linked.',
      'App linkedApp();',
      '',
      '} // namespace rngtk',
      '',
    ].join('\n'),
  );
  writeIfChanged(
    path.join(outputDir, 'LinkedApp.cpp'),
    [
      `// ${HEADER}`,
      '',
      '#include "LinkedApp.h"',
      '',
      ...packages.map(({gtk}) => `#include <${gtk.packageHeader}>`),
      '',
      'namespace rngtk {',
      '',
      'App linkedApp() {',
      '  App app;',
      `  app.name = ${JSON.stringify(project.name ?? '')};`,
      `  app.title = ${JSON.stringify(project.displayName ?? '')};`,
      // As Metro's bundle URLs name it, without its extension.
      `  app.entry = ${JSON.stringify(project.entry.replace(/\.[^./]+$/, ''))};`,
      `  app.applicationId = ${JSON.stringify(project.applicationId ?? '')};`,
      '#ifdef RNGTK_APPLICATION_ID_SUFFIX',
      '  app.applicationId += RNGTK_APPLICATION_ID_SUFFIX;',
      '#endif',
      `  app.version = ${JSON.stringify(project.version ?? DEFAULT_VERSION)};`,
      ...windowSizeLines(project.window ?? {}),
      ...(project.newWindow == null
        ? []
        : [
            `  app.newWindow = ${JSON.stringify(project.newWindow === true ? '' : project.newWindow)};`,
          ]),
      ...packages.map(({gtk}) => `  app.packages.push_back(${gtk.packageFactory}());`),
      '  return app;',
      '}',
      '',
      '} // namespace rngtk',
      '',
    ].join('\n'),
  );
}

module.exports = {
  name: 'autolink-gtk',
  description:
    "Links the app's native packages into its gtk/ project. Its " + 'CMakeLists.txt runs it.',
  func: autolink,
  options: [
    {
      name: '--output <directory>',
      description: 'Where to write autolinking.cmake and what it includes',
    },
  ],
};
