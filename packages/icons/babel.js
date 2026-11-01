/**
 * `@react-native-gtk/icons/babel`, for an app's babel.config.js: imports only
 * the icons a file names, each from its own module, rather than all of them, so
 * that the app has only those it uses.
 */

'use strict';

const icons = require('./icons.json');

const PACKAGE = '@react-native-gtk/icons';
const iconByComponent = new Map(icons.map(icon => [icon.component, icon.name]));

module.exports = function iconsBabelPlugin({types: t}) {
  return {
    name: 'react-native-gtk-icons',
    visitor: {
      ImportDeclaration(path) {
        const {node} = path;
        if (node.source.value !== PACKAGE || node.importKind === 'type') {
          return;
        }
        const replacements = [];
        const remaining = [];
        for (const specifier of node.specifiers) {
          const icon =
            t.isImportSpecifier(specifier) &&
            specifier.importKind !== 'type' &&
            iconByComponent.get(
              specifier.imported.name ?? specifier.imported.value,
            );
          if (icon) {
            replacements.push(
              t.importDeclaration(
                [t.importDefaultSpecifier(t.identifier(specifier.local.name))],
                t.stringLiteral(`${PACKAGE}/src/icons/${icon}`),
              ),
            );
          } else {
            remaining.push(specifier);
          }
        }
        if (replacements.length === 0) {
          return;
        }
        // What isn't an icon, such as a type, or `import *`, stays as it was.
        if (remaining.length > 0) {
          node.specifiers = remaining;
          path.insertAfter(replacements);
        } else {
          path.replaceWithMultiple(replacements);
        }
      },
    },
  };
};
