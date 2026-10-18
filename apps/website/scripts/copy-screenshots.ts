// Copies the screenshot tests' references into the site, so the docs show
// what the host renders, as the tests verify it, and never stale pictures.
import fs from 'node:fs';
import path from 'node:path';

const website = path.resolve(import.meta.dirname, '..');
const references = path.resolve(website, '../tests/references');
const destination = path.join(website, 'src/assets/screenshots');

fs.rmSync(destination, {recursive: true, force: true});
fs.mkdirSync(destination, {recursive: true});
for (const file of fs.readdirSync(references)) {
  if (file.endsWith('.png')) {
    fs.copyFileSync(path.join(references, file), path.join(destination, file));
  }
}
