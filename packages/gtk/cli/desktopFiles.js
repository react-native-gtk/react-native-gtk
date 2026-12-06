/**
 * What the desktop knows an app by, as GNOME's apps install it, from its
 * app.json, which `react-native generate-gtk` writes for an app with an
 * application ID: its launcher, which starts it through D-Bus activation and
 * declares what it opens, the D-Bus service that does, and its metainfo, which
 * software stores list it by, unless the app has its own.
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

/**
 * The day the app is built, as YYYY-MM-DD, or SOURCE_DATE_EPOCH's, for a
 * build that is the same each time.
 */
function releaseDate() {
  const epoch = process.env.SOURCE_DATE_EPOCH;
  const date = epoch != null ? new Date(Number(epoch) * 1000) : new Date();
  return date.toISOString().slice(0, 10);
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
    `Categories=${project.categories.map(category => `${category};`).join('')}`,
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
 * @param {ReturnType<typeof import('./config').projectConfig>} project
 * @param {{summary: string, description: string[], homepage: string, license: string | null}} metainfo
 */
function metainfoXml(project, {summary, description, homepage, license}) {
  const id = project.applicationId;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<component type="desktop-application">',
    `  <id>${id}</id>`,
    '  <metadata_license>CC0-1.0</metadata_license>',
    ...(license != null ? [`  <project_license>${xmlText(license)}</project_license>`] : []),
    `  <name>${xmlText(project.displayName ?? project.name)}</name>`,
    `  <summary>${xmlText(summary)}</summary>`,
    '  <description>',
    ...description.map(paragraph => `    <p>${xmlText(paragraph)}</p>`),
    '  </description>',
    `  <url type="homepage">${xmlText(homepage)}</url>`,
    `  <launchable type="desktop-id">${id}.desktop</launchable>`,
    '  <releases>',
    `    <release version="${xmlText(project.version)}" date="${releaseDate()}"/>`,
    '  </releases>',
    '</component>',
    '',
  ].join('\n');
}

/**
 * Writes the app's launcher and D-Bus service into `outputDir`, and its
 * metainfo, if the app has one made from its app.json, named after its
 * application ID. Returns the metainfo to install: the app's own file, the
 * one written, or null.
 *
 * @param {ReturnType<typeof import('./config').projectConfig>} project
 * @param {string} outputDir
 * @param {string} bindir Where the build installs the executable.
 * @returns {string | null}
 */
function writeDesktopFiles(project, outputDir, bindir) {
  const executable = path.posix.join(bindir, project.name);
  const id = project.applicationId;
  writeIfChanged(path.join(outputDir, `${id}.desktop`), desktopEntry(project, executable));
  writeIfChanged(path.join(outputDir, `${id}.service`), dbusService(project, executable));
  if (project.metainfo == null) {
    return null;
  }
  if (project.metainfo.file != null) {
    return project.metainfo.file;
  }
  const file = path.join(outputDir, `${id}.metainfo.xml`);
  writeIfChanged(file, metainfoXml(project, project.metainfo));
  return file;
}

module.exports = {writeDesktopFiles};
