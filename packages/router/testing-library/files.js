// The route files of a directory, relative to the directory Jest runs in, by
// their paths in it, each with what loads it: in plain JavaScript, as Node's
// modules have no types in an app.

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SOURCE = /\.[jt]sx?$/;

function routeFiles(directory) {
  const root = path.resolve(directory);
  const files = {};
  const add = dir => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        add(file);
      } else if (SOURCE.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        files[path.relative(root, file).split(path.sep).join('/')] = () => require(file);
      }
    }
  };
  add(root);
  return files;
}

module.exports = {routeFiles};
