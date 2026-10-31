const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

module.exports = mergeConfig(getDefaultConfig(__dirname), {
  // What finds the routes in app/.
  transformer: {unstable_allowRequireContext: true},
});
