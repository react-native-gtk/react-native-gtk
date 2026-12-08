/**
 * The tests' resolver: React Native's, with react-native's modules resolved as
 * Metro resolves them on gtk, the platform's in place of those they replace
 * (@react-native-gtk/gtk/resolver).
 */

'use strict';

const path = require('node:path');
const {reactNativeOverrides} = require('@react-native-gtk/gtk/resolver');

const upstream = require('@react-native/jest-preset');

const resolve = require(upstream.resolver);
const {directoryOf, overrideOf} = reactNativeOverrides(
  path.dirname(
    require.resolve('react-native/package.json', {
      paths: [path.dirname(require.resolve('@react-native/jest-preset'))],
    }),
  ),
);

module.exports = (request, options) =>
  overrideOf(options.basedir, request) ??
  resolve(request, {...options, basedir: directoryOf(options.basedir, request)});
