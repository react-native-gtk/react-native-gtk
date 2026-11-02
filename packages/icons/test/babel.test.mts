// What keeps only the icons an app uses: the Babel plugin, and the Metro config
// that applies it.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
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
    const code = transform("import {LoupeIcon, EditCopyIcon} from '@react-native-gtk/icons';");
    assert.match(code, /import LoupeIcon from "@react-native-gtk\/icons\/src\/icons\/loupe"/);
    assert.match(
      code,
      /import EditCopyIcon from "@react-native-gtk\/icons\/src\/icons\/edit-copy"/,
    );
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
    const mixed = transform("import {LoupeIcon, type IconProps} from '@react-native-gtk/icons';");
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

describe("Metro's config", () => {
  // An app that depends on the icons, without a Babel config of its own.
  const app = path.resolve(import.meta.dirname, '../../../apps/benchmarks');

  it('is the platform’s default for an app with the icons', () => {
    const {getDefaultConfig} = require('@react-native-gtk/gtk/metro-config');
    assert.equal(
      getDefaultConfig(app).transformer.babelTransformerPath,
      require.resolve('../metro-babel-transformer.js'),
    );
  });

  it('transforms with the plugin, on React Native’s transformer', async () => {
    const transformer = require('../metro-babel-transformer.js');
    const {ast} = await transformer.transform({
      filename: path.join(app, 'file.tsx'),
      options: {projectRoot: app, dev: true, hot: false, platform: 'gtk'},
      plugins: [],
      src: "import {LoupeIcon} from '@react-native-gtk/icons';\nexport default LoupeIcon;",
    });
    assert.match(JSON.stringify(ast), /@react-native-gtk\/icons\/src\/icons\/loupe/);
  });
});
