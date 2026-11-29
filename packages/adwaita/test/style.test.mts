// That the generated style and theme are what libadwaita's stylesheet gives,
// in the GNOME SDK the platform targets: a change in either fails here, until
// scripts/generate-style.mts rewrites them.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {STYLE_FILE, THEME_FILE, generateStyle, generateTheme} from '../scripts/style.mts';

const OUT_OF_DATE = 'is out of date: run node packages/adwaita/scripts/generate-style.mts';

test("the generated style is libadwaita's", () => {
  assert.equal(
    fs.readFileSync(STYLE_FILE, 'utf8'),
    generateStyle(),
    `${STYLE_FILE} ${OUT_OF_DATE}`,
  );
});

test("the generated theme is libadwaita's", () => {
  assert.equal(
    fs.readFileSync(THEME_FILE, 'utf8'),
    generateTheme(),
    `${THEME_FILE} ${OUT_OF_DATE}`,
  );
});
