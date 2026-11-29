// That the generated style is what libadwaita's stylesheet gives, in the GNOME
// SDK the platform targets: a change in either fails here, until
// scripts/generate-style.mts rewrites it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {STYLE_FILE, generateStyle} from '../scripts/style.mts';

test("the generated style is libadwaita's", () => {
  assert.equal(
    fs.readFileSync(STYLE_FILE, 'utf8'),
    generateStyle(),
    'src/style.generated.ts is out of date: run node packages/adwaita/scripts/generate-style.mts',
  );
});
