/**
 * Writes the host's generated theme (theme.mts) from libadwaita's
 * stylesheet, in the GNOME SDK the platform targets, which this runs through
 * Flatpak. Run it after the platform raises its GNOME release; `pnpm
 * test:styles` fails until then.
 *
 * Usage: node generate-theme.mts
 */

import fs from 'node:fs';

import {THEME_FILE, generateTheme} from './theme.mts';

fs.writeFileSync(THEME_FILE, generateTheme());
console.log(`Wrote ${THEME_FILE}.`);
