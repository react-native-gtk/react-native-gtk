// The API reference as the website and the shipped docs write it: every
// export of a documented package has a doc comment, and so do its props,
// options and members; the page config names what exists; and every link
// and screenshot reaches something.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {it} from 'node:test';

import {DOCUMENTED, PACKAGES} from '../pages.mts';
import {markdownPages} from '../render-markdown.mts';

const WEBSITE = path.resolve(import.meta.dirname, '../../..');
const DOCS = path.join(WEBSITE, 'src/content/docs');
const REFERENCES = path.resolve(WEBSITE, '../tests/references');

const {pages, errors} = markdownPages();

it('has no unknown tags, links to nothing, or unnamed libraries', () => {
  assert.deepEqual(errors, []);
});

it('documents every export of a documented package, and its props and members', async () => {
  const {extract} = await import('../extract.mts');
  for (const name of DOCUMENTED) {
    assert.ok(
      PACKAGES.some(config => config.package === name),
      `${name} is documented but not in the reference`,
    );
  }
  const packages = extract(PACKAGES.map(config => ({name: config.package, omit: config.omit})));
  const missing = packages
    .filter(pkg => DOCUMENTED.includes(pkg.name))
    .flatMap(pkg => pkg.missing.map(each => `${each.package}: ${each.name}`));
  assert.deepEqual(missing, [], 'these have no doc comment');
});

// A PNG's width and height, from its header.
function pngSize(file: string): [number, number] {
  const header = fs.readFileSync(file).subarray(16, 24);
  return [header.readUInt32BE(0), header.readUInt32BE(4)];
}

it('shows screenshots that exist, cropped within them', () => {
  for (const config of PACKAGES) {
    for (const page of config.pages) {
      const {screenshot} = page;
      if (screenshot == null) {
        continue;
      }
      const names = screenshot.dark
        ? [screenshot.name, `${screenshot.name}-dark`]
        : [screenshot.name];
      for (const name of names) {
        const file = path.join(REFERENCES, `${name}.png`);
        assert.ok(fs.existsSync(file), `${page.export}'s screenshot ${name} doesn't exist`);
        // In the app's coordinates, as crops are: references are taken at
        // scale 2.
        const [width, height] = pngSize(file).map(pixels => pixels / 2);
        const [x, y, cropWidth, cropHeight] = screenshot.crop ?? [0, 0, width, height];
        assert.ok(
          x >= 0 && y >= 0 && x + cropWidth <= width && y + cropHeight <= height,
          `${page.export}'s crop doesn't fit in ${name}, ${width} by ${height}`,
        );
      }
    }
  }
});

// Whether a website path is a page: the docs' own, or the reference's.
function isPage(target: string): boolean {
  const page = target.replace(/^\/|\/$/g, '');
  return (
    pages.some(each => each.path === page) ||
    ['.md', '.mdx', '/index.md', '/index.mdx'].some(extension =>
      fs.existsSync(path.join(DOCS, `${page}${extension}`)),
    )
  );
}

it("links to the website's pages that are there", () => {
  for (const page of pages) {
    const prose = page.body.replace(/^\s*```[\s\S]*?^\s*```/gm, '');
    for (const [, target] of prose.matchAll(/\]\((\/[^)#\s]*)(#[^)\s]*)?\)/g)) {
      assert.ok(isPage(target), `${page.path} links to ${target}, which isn't a page`);
    }
  }
});
