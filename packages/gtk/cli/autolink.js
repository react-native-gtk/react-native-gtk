/**
 * Autolinking: links an app's native packages into its build, as React
 * Native's autolinking does on Android, for `react-native generate-gtk`:
 *
 * - the CMake that builds each package, with its codegen library, and
 *   RNGTK_LINKED_LIBRARIES, which the app's executable links;
 * - LinkedApp.cpp: linkedApp(), the app as its app.json describes it, with its
 *   packages' rngtk::Package objects;
 * - codegen/<library>: each package's codegen output, generated as on
 *   Android, whose C++ the platform uses.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {generateSpecs, writeIfChanged} = require('./codegen');

const HEADER = 'Written by `react-native generate-gtk`. Do not edit.';

function cmakePath(file) {
  return JSON.stringify(file.split(path.sep).join('/'));
}

/**
 * What sets the window's sizes, and whether it has a title bar, as app.json
 * gives them, leaving App's defaults for the rest.
 *
 * @param {Record<string, number | boolean>} window
 */
function windowLines(window) {
  const fields = {
    width: 'windowSize.width',
    height: 'windowSize.height',
    minimumWidth: 'minimumWindowSize.width',
    minimumHeight: 'minimumWindowSize.height',
  };
  return Object.entries(fields)
    .filter(([key]) => window[key] != null)
    .map(([key, field]) => `  app.${field} = ${window[key]};`)
    .concat(window.titleBar == null ? [] : [`  app.windowTitleBar = ${window.titleBar};`]);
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
 * Links the app's native packages: writes LinkedApp.cpp and their codegen
 * output into `outputDir`, and returns the CMake that builds them, and the
 * files that decide what it writes.
 *
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {ReturnType<typeof import('./config').projectConfig>} project
 * @param {string} outputDir
 * @returns {{cmake: string[], inputs: string[]}}
 */
function linkPackages(ctx, project, outputDir) {
  const packages = Object.values(ctx.dependencies)
    .map(dependency => ({dependency, gtk: dependency.platforms.gtk}))
    .filter(({gtk}) => gtk != null)
    .sort((a, b) => a.dependency.name.localeCompare(b.dependency.name));

  const cmake = [];
  for (const [index, {dependency, gtk}] of packages.entries()) {
    cmake.push(`# ${dependency.name}`);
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
      '',
    );
  }
  cmake.push('set(RNGTK_LINKED_LIBRARIES', ...packages.map(({gtk}) => `  ${gtk.cmakeTarget}`), ')');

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
      `  app.name = ${JSON.stringify(project.name)};`,
      `  app.title = ${JSON.stringify(project.displayName ?? '')};`,
      // As Metro's bundle URLs name it, without its extension.
      `  app.entry = ${JSON.stringify(project.entry.replace(/\.[^./]+$/, ''))};`,
      `  app.applicationId = ${JSON.stringify(project.applicationId ?? '')};`,
      '#ifdef RNGTK_APPLICATION_ID_SUFFIX',
      '  app.applicationId += RNGTK_APPLICATION_ID_SUFFIX;',
      '#endif',
      `  app.version = ${JSON.stringify(project.version)};`,
      ...windowLines(project.window),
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
  return {cmake, inputs: packages.flatMap(packageInputs)};
}

module.exports = {HEADER, cmakePath, linkPackages};
