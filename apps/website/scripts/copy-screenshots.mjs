// Copies the screenshot tests' references into the site, so the docs show
// what the host renders, as the tests verify it, and never stale pictures.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const website = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const references = path.resolve(website, '../tests/references');
const destination = path.join(website, 'src/assets/screenshots');

fs.rmSync(destination, {recursive: true, force: true});
fs.mkdirSync(destination, {recursive: true});
for (const file of fs.readdirSync(references)) {
  if (file.endsWith('.png')) {
    fs.copyFileSync(path.join(references, file), path.join(destination, file));
  }
}
