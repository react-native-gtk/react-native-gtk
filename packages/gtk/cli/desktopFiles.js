/**
 * What the desktop knows an app by, as GNOME's apps install it, from its
 * app.json, which `react-native generate-gtk` writes for an app with an
 * application ID: its launcher, which starts it through D-Bus activation and
 * declares what it opens, and the D-Bus service that does.
 */

'use strict';

const path = require('node:path');

const {writeIfChanged} = require('./codegen');

/**
 * A value of the Desktop Entry Specification's string type, escaped.
 *
 * @param {string} value
 */
function desktopString(value) {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll('\t', '\\t')
    .replaceAll('\r', '\\r')
    .replace(/^ /, '\\s');
}

/**
 * An argument of an Exec line, quoted as the Desktop Entry Specification and
 * D-Bus both read it, when it needs to be.
 *
 * @param {string} argument
 */
function execArgument(argument) {
  return /[\s"'\\><~|&;$*?#()`]/.test(argument)
    ? `"${argument.replace(/["`$\\]/g, '\\$&')}"`
    : argument;
}

/**
 * @param {ReturnType<typeof import('./config').projectConfig>} project
 * @param {string} executable The installed executable.
 */
function desktopEntry(project, executable) {
  const mimeTypes = [
    ...project.mimeTypes,
    ...project.schemes.map(scheme => `x-scheme-handler/${scheme}`),
  ];
  return [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${desktopString(project.displayName ?? project.name)}`,
    // % starts a field code there, such as %U, the files and URLs it opens.
    `Exec=${desktopString(execArgument(executable).replaceAll('%', '%%'))} %U`,
    `Icon=${project.applicationId}`,
    'Terminal=false',
    ...(project.categories.length > 0
      ? [`Categories=${project.categories.map(category => `${category};`).join('')}`]
      : []),
    'StartupNotify=true',
    'DBusActivatable=true',
    // Whether GNOME Shell offers "New Window": app.json's gtk.newWindow.
    `SingleMainWindow=${project.newWindow == null ? 'true' : 'false'}`,
    ...(mimeTypes.length > 0 ? [`MimeType=${mimeTypes.map(type => `${type};`).join('')}`] : []),
    '',
  ].join('\n');
}

/**
 * @param {ReturnType<typeof import('./config').projectConfig>} project
 * @param {string} executable The installed executable.
 */
function dbusService(project, executable) {
  return [
    '[D-BUS Service]',
    `Name=${project.applicationId}`,
    `Exec=${execArgument(executable)} --gapplication-service`,
    '',
  ].join('\n');
}

/**
 * Writes the app's launcher and D-Bus service into `outputDir`, named after
 * its application ID.
 *
 * @param {ReturnType<typeof import('./config').projectConfig>} project
 * @param {string} outputDir
 * @param {string} bindir Where the build installs the executable.
 */
function writeDesktopFiles(project, outputDir, bindir) {
  const executable = path.posix.join(bindir, project.name);
  const id = project.applicationId;
  writeIfChanged(path.join(outputDir, `${id}.desktop`), desktopEntry(project, executable));
  writeIfChanged(path.join(outputDir, `${id}.service`), dbusService(project, executable));
}

module.exports = {writeDesktopFiles};
