/**
 * `react-native generate-gtk`: writes what an app's build generates from its
 * app.json and its dependencies, which the platform's CMake project for apps
 * (host/app) runs when it is configured, and includes app.cmake of:
 *
 * - app.cmake: the host, the native packages (autolink.js), and what the
 *   project builds and installs: RNGTK_APP_NAME, the executable's name,
 *   RNGTK_APP_ENTRY and RNGTK_METRO_CONFIG for the bundle, and
 *   RNGTK_APPLICATION_ID, RNGTK_APP_ICON and RNGTK_APP_METAINFO for the
 *   desktop;
 * - LinkedApp.cpp and the packages' codegen output (autolink.js);
 * - with an application ID, the launcher, the D-Bus service and the metainfo
 *   (desktopFiles.js).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {HEADER, cmakePath, linkPackages} = require('./autolink');
const {writeIfChanged} = require('./codegen');
const {writeDesktopFiles} = require('./desktopFiles');
const {fail} = require('./fail');
const {defaultMetroConfig} = require('./metroConfig');

const HOST_DIR = path.join(__dirname, '..', 'host');

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 * @param {{output?: string, bindir?: string}} args
 */
async function generate(_argv, ctx, args) {
  if (args.output == null || args.bindir == null) {
    fail('generate-gtk needs --output, where to write, and --bindir, where the build installs.');
  }
  const outputDir = path.resolve(args.output);
  const project = ctx.project.gtk;
  const {cmake: packages, inputs} = linkPackages(ctx, project, outputDir);
  const metainfo =
    project.applicationId != null ? writeDesktopFiles(project, outputDir, args.bindir) : null;
  const appConfig = path.join(ctx.root, 'react-native.config.js');
  const dependsOn = [
    path.join(ctx.root, 'package.json'),
    ...[path.join(ctx.root, 'app.json'), appConfig].filter(file => fs.existsSync(file)),
    ...(project.icon != null ? [project.icon] : []),
    ...(project.metainfo?.file != null ? [project.metainfo.file] : []),
    ...inputs,
  ];

  writeIfChanged(
    path.join(outputDir, 'app.cmake'),
    [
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
      '',
      ...packages,
      '',
      '# What this file depends on: generate-gtk runs again when it changes.',
      'set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS',
      ...dependsOn.map(file => `  ${cmakePath(file)}`),
      ')',
      '',
      "# The app's executable's name, the file its bundle starts from, relative to",
      '# the app, and the Metro config the bundle is built with, for an app without',
      '# one of its own, or empty.',
      `set(RNGTK_APP_NAME ${JSON.stringify(project.name)})`,
      `set(RNGTK_APP_ENTRY ${JSON.stringify(project.entry)})`,
      `set(RNGTK_METRO_CONFIG ${cmakePath((await defaultMetroConfig(ctx.root)) ?? '')})`,
      '',
      "# The app's application ID, or empty for none, with which it installs its",
      '# launcher and D-Bus service, written here, and its icon and its metainfo,',
      '# if it has them.',
      `set(RNGTK_APPLICATION_ID ${JSON.stringify(project.applicationId ?? '')})`,
      `set(RNGTK_APP_ICON ${cmakePath(project.icon ?? '')})`,
      `set(RNGTK_APP_METAINFO ${cmakePath(metainfo ?? '')})`,
      '',
    ].join('\n'),
  );
}

module.exports = {
  name: 'generate-gtk',
  description:
    "Writes what the app's build generates from its app.json and its dependencies: " +
    'its native packages, linked, and what the desktop knows it by. The build runs it.',
  func: generate,
  options: [
    {
      name: '--output <directory>',
      description: 'Where to write app.cmake and what it includes',
    },
    {
      name: '--bindir <directory>',
      description: 'Where the build installs the executable, which the launcher names',
    },
  ],
};
