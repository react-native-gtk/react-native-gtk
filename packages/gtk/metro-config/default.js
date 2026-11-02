/**
 * What the CLI gives Metro (`--config`) for an app without a Metro config of
 * its own: the default for the app it runs in.
 */

'use strict';

const {getDefaultConfig} = require('.');

module.exports = getDefaultConfig(process.cwd());
