/**
 * `react-native autolink-gtk`: links an app's native packages into its
 * native project, as React Native's autolinking does on Android. The app's
 * CMakeLists.txt runs it when it is configured, and includes what it writes:
 *
 * - autolinking.cmake: the host, each package's codegen library and CMake
 *   project, and RNGTK_LINKED_LIBRARIES and RNGTK_LINKED_SOURCES for the
 *   app's executable;
 * - LinkedApp.h and LinkedApp.cpp: linkedApp(), the app as its app.json
 *   describes it, with its packages' rngtk::Package objects;
 * - codegen/<library>: each package's codegen output, generated as on
 *   Android, whose C++ the platform uses.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const HOST_DIR = path.join(__dirname, '..', 'host');

const HEADER = 'Written by `react-native autolink-gtk`. Do not edit.';

/**
 * Writes `content` to `file`, unless it already holds it, so an unchanged
 * file does not rebuild what depends on it.
 */
function writeIfChanged(file, content) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) {
    return;
  }
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, content);
}

// Copies the files of `source` into `target`, those that changed only.
function copyChanged(source, target) {
  for (const entry of fs.readdirSync(source, {withFileTypes: true})) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      copyChanged(from, to);
    } else {
      writeIfChanged(to, fs.readFileSync(from, 'utf8'));
    }
  }
}

function cmakePath(file) {
  return JSON.stringify(file.split(path.sep).join('/'));
}

/**
 * Generates a package's specs, as React Native's Android build does, into
 * `outputDir`, rewriting only the files that changed. Returns the directory
 * with their C++.
 */
function generateSpecs(dependency, gtk, ctx, outputDir) {
  fs.mkdirSync(path.dirname(outputDir), {recursive: true});
  const generatedDir = fs.mkdtempSync(`${outputDir}.`);
  try {
    generateSpecsInto(dependency, gtk, ctx, generatedDir);
    copyChanged(generatedDir, outputDir);
  } finally {
    fs.rmSync(generatedDir, {recursive: true, force: true});
  }
  return path.join(outputDir, 'jni');
}

function generateSpecsInto(dependency, gtk, ctx, outputDir) {
  const {name, type = 'all', jsSrcsDir = '.', android = {}} = gtk.codegenConfig;
  const reactNativeDir = ctx.reactNativePath;
  const codegenDir = path.dirname(
    require.resolve('@react-native/codegen/package.json', {
      paths: [reactNativeDir],
    }),
  );
  const schema = path.join(outputDir, 'schema.json');
  childProcess.execFileSync(
    process.execPath,
    [
      path.join(codegenDir, 'lib/cli/combine/combine-js-to-schema-cli.js'),
      '--platform',
      'android',
      '--libraryName',
      name,
      schema,
      path.join(dependency.root, jsSrcsDir),
    ],
    {stdio: 'inherit'},
  );
  childProcess.execFileSync(
    process.execPath,
    [
      path.join(reactNativeDir, 'scripts/generate-specs-cli.js'),
      '--platform',
      'android',
      '--schemaPath',
      schema,
      '--outputDir',
      outputDir,
      '--libraryName',
      name,
      '--libraryType',
      type,
      ...(android.javaPackageName != null
        ? ['--javaPackageName', android.javaPackageName]
        : []),
    ],
    {stdio: 'inherit'},
  );
}

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output: string}} args
 */
function autolink(_argv, ctx, args) {
  if (args.output == null) {
    throw new Error('autolink-gtk needs --output, where to write.');
  }
  const outputDir = path.resolve(args.output);
  const packages = Object.values(ctx.dependencies)
    .map(dependency => ({dependency, gtk: dependency.platforms.gtk}))
    .filter(({gtk}) => gtk != null)
    .sort((a, b) => a.dependency.name.localeCompare(b.dependency.name));

  const cmake = [
    `# ${HEADER}`,
    '',
    '# The host, unless the build already has it.',
    'if(NOT TARGET rngtk::host)',
    `  add_subdirectory(${cmakePath(HOST_DIR)} rngtk-host)`,
    'endif()',
  ];
  for (const [index, {dependency, gtk}] of packages.entries()) {
    cmake.push('', `# ${dependency.name}`);
    if (gtk.codegenConfig != null) {
      const codegenDir = generateSpecs(
        dependency,
        gtk,
        ctx,
        path.join(outputDir, 'codegen', gtk.codegenConfig.name),
      );
      cmake.push(
        `rngtk_add_codegen_library(${gtk.codegenConfig.name} ${cmakePath(codegenDir)})`,
      );
    }
    cmake.push(
      `if(NOT TARGET ${gtk.cmakeTarget})`,
      `  add_subdirectory(${cmakePath(gtk.sourceDir)} packages/${index})`,
      'endif()',
    );
  }
  cmake.push(
    '',
    'set(RNGTK_LINKED_LIBRARIES',
    ...packages.map(({gtk}) => `  ${gtk.cmakeTarget}`),
    ')',
    `set(RNGTK_LINKED_SOURCES ${cmakePath(path.join(outputDir, 'LinkedApp.cpp'))})`,
    `set(RNGTK_LINKED_INCLUDE_DIR ${cmakePath(outputDir)})`,
    '',
  );
  writeIfChanged(path.join(outputDir, 'autolinking.cmake'), cmake.join('\n'));

  const project = ctx.project.gtk ?? {};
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
      `  app.applicationId = ${JSON.stringify(project.applicationId ?? '')};`,
      ...packages.map(
        ({gtk}) => `  app.packages.push_back(${gtk.packageFactory}());`,
      ),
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
    "Links the app's native packages into its gtk/ project. Its " +
    'CMakeLists.txt runs it.',
  func: autolink,
  options: [
    {
      name: '--output <directory>',
      description: 'Where to write autolinking.cmake and what it includes',
    },
  ],
};
