/**
 * The repository's Jest tests, on this preset: those of each package's mocks,
 * in its jest/test/, and the app template's, as a new app runs them.
 */

'use strict';

const path = require('node:path');

const packageTests = name => ({
  displayName: name,
  preset: path.join(__dirname, 'jest-preset.js'),
  rootDir: path.join(__dirname, '..', name),
  roots: ['<rootDir>/jest'],
});

module.exports = {
  projects: [
    packageTests('gtk'),
    packageTests('adwaita'),
    packageTests('file-system'),
    packageTests('portals'),
    packageTests('video'),
    path.join(__dirname, '../create-react-native-gtk/template'),
  ],
};
