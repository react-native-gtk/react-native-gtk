/**
 * The tests' transformer: babel-jest, with the Babel config Metro gives the
 * app. That is the app's own (a babel.config.js) if it has one, and React
 * Native's preset if not, with the icons' Babel plugin when the app has the
 * icons, as their Metro transformer adds it, so a test loads only the icons it
 * imports.
 */

'use strict';

const babel = require('@babel/core');
const {getCacheKey: getPresetCacheKey} = require('@react-native/babel-preset');
const {createTransformer} = require('babel-jest');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Each app's (rootDir's) transformer, and what its output depends on besides
// what babel-jest knows.
const transformers = new Map();

function transformerFor(rootDir) {
  let transformer = transformers.get(rootDir);
  if (transformer == null) {
    const options = {plugins: []};
    const cacheKeyParts = [fs.readFileSync(__filename)];
    const config = babel.loadPartialConfig({
      cwd: rootDir,
      root: rootDir,
      filename: path.join(rootDir, 'index.js'),
    });
    if (!config?.hasFilesystemConfig()) {
      options.presets = [require.resolve('@react-native/babel-preset')];
      cacheKeyParts.push(getPresetCacheKey());
    }
    let iconsPlugin = null;
    try {
      iconsPlugin = require.resolve('@react-native-gtk/icons/babel', {paths: [rootDir]});
    } catch {}
    if (iconsPlugin != null) {
      options.plugins.push(iconsPlugin);
      for (const file of ['babel.js', 'icons.json']) {
        cacheKeyParts.push(fs.readFileSync(path.join(path.dirname(iconsPlugin), file)));
      }
    }
    const cacheKey = crypto.createHash('md5');
    for (const part of cacheKeyParts) {
      cacheKey.update(part);
    }
    transformer = {babelJest: createTransformer(options), cacheKey: cacheKey.digest('hex')};
    transformers.set(rootDir, transformer);
  }
  return transformer;
}

const withCacheKey = (key, {cacheKey}) =>
  crypto.createHash('md5').update(key).update(cacheKey).digest('hex');

module.exports = {
  canInstrument: true,
  getCacheKey(sourceText, sourcePath, options) {
    const transformer = transformerFor(options.config.rootDir);
    return withCacheKey(
      transformer.babelJest.getCacheKey(sourceText, sourcePath, options),
      transformer,
    );
  },
  async getCacheKeyAsync(sourceText, sourcePath, options) {
    const transformer = transformerFor(options.config.rootDir);
    return withCacheKey(
      await transformer.babelJest.getCacheKeyAsync(sourceText, sourcePath, options),
      transformer,
    );
  },
  process(sourceText, sourcePath, options) {
    return transformerFor(options.config.rootDir).babelJest.process(
      sourceText,
      sourcePath,
      options,
    );
  },
  processAsync(sourceText, sourcePath, options) {
    return transformerFor(options.config.rootDir).babelJest.processAsync(
      sourceText,
      sourcePath,
      options,
    );
  },
};
