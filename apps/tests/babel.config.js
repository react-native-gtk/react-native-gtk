module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: ['@react-native-gtk/icons/babel'],
  overrides: [
    {
      // The platform package is a copy of react-native's JavaScript. In an
      // app it is in node_modules, which the preset leaves alone; here it is
      // a workspace package, so its own imports of react-native's internals
      // would be reported as the app's deep imports.
      test: /[/\\]packages[/\\]gtk[/\\]/,
      presets: [
        [
          'module:@react-native/babel-preset',
          {disableDeepImportWarnings: true},
        ],
      ],
    },
  ],
};
