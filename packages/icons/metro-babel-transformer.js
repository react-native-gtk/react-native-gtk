/**
 * The Babel transformer `withIcons` gives Metro: React Native's, the one the
 * app's @react-native/metro-config has, with the icons' Babel plugin.
 */

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const iconsBabelPlugin = require('./babel');

// What the plugin's output depends on.
const CACHE_KEY_FILES = [__filename, 'babel.js', 'icons.json'].map(file =>
  path.resolve(__dirname, file),
);

function reactNativeTransformer(projectRoot) {
  const metroConfig = require.resolve('@react-native/metro-config', {paths: [projectRoot]});
  return require(require.resolve('@react-native/metro-babel-transformer', {paths: [metroConfig]}));
}

function transform(args) {
  return reactNativeTransformer(args.options.projectRoot).transform({
    ...args,
    plugins: [...(args.plugins ?? []), iconsBabelPlugin],
  });
}

function getCacheKey(options) {
  const key = crypto.createHash('md5');
  key.update(reactNativeTransformer(options.projectRoot).getCacheKey(options));
  for (const file of CACHE_KEY_FILES) {
    key.update(fs.readFileSync(file));
  }
  return key.digest('hex');
}

module.exports = {transform, getCacheKey};
