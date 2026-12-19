/**
 * Writes the package's generated style (style.mts) from libadwaita's
 * stylesheet, in the GNOME SDK the platform targets, which this runs through
 * Flatpak. Run it after the platform raises its GNOME release; `pnpm
 * test:styles` fails until then.
 *
 * Usage: node generate-style.mts
 */

import fs from 'node:fs';

import {STYLE_FILE, generateStyle} from './style.mts';

fs.writeFileSync(STYLE_FILE, generateStyle());
console.log(`Wrote ${STYLE_FILE}.`);
