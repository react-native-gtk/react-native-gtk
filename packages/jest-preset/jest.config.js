/**
 * The repository's Jest tests, on this preset: those of each package's mocks,
 * in its jest/test/, of the router's testing library, and of the playground,
 * which has a babel.config.js of its own. The app template's run on their
 * own, from the template, as a new app runs them.
 */

'use strict';

const path = require('node:path');

const packageTests = (name, root = 'jest') => ({
  displayName: name,
  preset: path.join(__dirname, 'jest-preset.js'),
  rootDir: path.join(__dirname, '..', name),
  roots: [`<rootDir>/${root}`],
  // As GNOME's apps' windows, whose screens show their own header bars.
  testEnvironmentOptions: {windowTitleBar: false},
});

module.exports = {
  projects: [
    packageTests('gtk'),
    packageTests('widgets'),
    packageTests('file-system'),
    packageTests('portals'),
    packageTests('video'),
    packageTests('router', 'testing-library'),
    path.join(__dirname, '../../apps/playground'),
  ],
};
