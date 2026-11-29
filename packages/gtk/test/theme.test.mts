// That the host's generated GTK theme is what GTK's own stylesheets give, in
// the GNOME SDK the platform targets: a change in either fails here, until
// scripts/generate-theme.mts rewrites it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {THEME_FILE, generateTheme} from '../scripts/theme.mts';

test("the generated theme is GTK's", () => {
  assert.equal(
    fs.readFileSync(THEME_FILE, 'utf8'),
    generateTheme(),
    `${THEME_FILE} is out of date: run node packages/gtk/scripts/generate-theme.mts`,
  );
});
