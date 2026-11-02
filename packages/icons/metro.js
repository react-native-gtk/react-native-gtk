/**
 * `withIcons(config)`, for an app's metro.config.js: Metro transforms the
 * app's code with the icons' Babel plugin, whatever the app's Babel config
 * says, so that the app has only the icons it imports. The platform's
 * `getDefaultConfig` applies it to an app that depends on this package.
 */

'use strict';

function withIcons(config) {
  return {
    ...config,
    transformer: {
      ...config.transformer,
      babelTransformerPath: require.resolve('./metro-babel-transformer'),
    },
  };
}

module.exports = {withIcons};
