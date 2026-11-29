/**
 * Writes the package's generated style and theme (style.mts) from libadwaita's
 * stylesheet, in the GNOME SDK the platform targets, which this runs through
 * Flatpak. Run it after the platform raises its GNOME release; `pnpm
 * test:styles` fails until then.
 *
 * Usage: node generate-style.mts
 */

import fs from 'node:fs';

import {STYLE_FILE, THEME_FILE, generateStyle, generateTheme} from './style.mts';

fs.writeFileSync(STYLE_FILE, generateStyle());
fs.writeFileSync(THEME_FILE, generateTheme());
console.log(`Wrote ${STYLE_FILE} and ${THEME_FILE}.`);
