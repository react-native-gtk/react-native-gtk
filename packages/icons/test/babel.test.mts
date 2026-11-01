// What keeps only the icons an app uses: the Babel plugin.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {describe, it} from 'node:test';

const require = createRequire(import.meta.url);
const babel = require('@babel/core');
const plugin = require('../babel.js');

function transform(code: string) {
  return babel.transformSync(code, {
    babelrc: false,
    configFile: false,
    filename: 'file.tsx',
    parserOpts: {plugins: ['typescript', 'jsx']},
    plugins: [plugin],
  }).code as string;
}

describe('the Babel plugin', () => {
  it('imports each icon from its own module', () => {
    const code = transform(
      "import {LoupeIcon, EditCopyIcon} from '@react-native-gtk/icons';",
    );
    assert.match(code, /import LoupeIcon from "@react-native-gtk\/icons\/src\/icons\/loupe"/);
    assert.match(code, /import EditCopyIcon from "@react-native-gtk\/icons\/src\/icons\/edit-copy"/);
    assert.doesNotMatch(code, /from ['"]@react-native-gtk\/icons['"]/);
  });

  it('keeps a local name', () => {
    assert.match(
      transform("import {LoupeIcon as Search} from '@react-native-gtk/icons';"),
      /import Search from "@react-native-gtk\/icons\/src\/icons\/loupe"/,
    );
  });

  it('finds icons whose names were spelled out', () => {
    assert.match(
      transform("import {ThreeDBoxIcon, TriangleButtonIcon} from '@react-native-gtk/icons';"),
      /icons\/3d-box"[\s\S]*icons\/triangle-button"/,
    );
  });

  it('leaves types, and what it can’t tell the use of', () => {
    const mixed = transform(
      "import {LoupeIcon, type IconProps} from '@react-native-gtk/icons';",
    );
    assert.match(mixed, /type IconProps/);
    assert.match(mixed, /icons\/loupe"/);
    for (const code of [
      "import * as Icons from '@react-native-gtk/icons';",
      "import type {IconProps} from '@react-native-gtk/icons';",
      "import {NoSuchIcon} from '@react-native-gtk/icons';",
      "import {LoupeIcon} from 'another-package';",
    ]) {
      assert.doesNotMatch(transform(code), /src\/icons\//, code);
    }
  });
});
