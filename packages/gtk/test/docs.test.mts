// The docs the package ships for apps (scripts/docs.mts): plain Markdown, an
// index of every page, and links that reach a page and a heading in it.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, before, it} from 'node:test';

import {PAGES} from '../scripts/docs.mts';

const output = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-docs-test-'));
after(() => fs.rmSync(output, {recursive: true}));

before(() => {
  const result = spawnSync(
    process.execPath,
    [path.join(import.meta.dirname, '../scripts/docs.mts'), output],
    {encoding: 'utf8'},
  );
  assert.equal(result.status, 0, result.stderr);
});

const pages = PAGES.flatMap(([, sectionPages]) => sectionPages);

// A page's prose, without its code blocks.
function prose(file: string): string {
  return fs.readFileSync(file, 'utf8').replace(/^\s*```[\s\S]*?^\s*```/gm, '');
}

// The anchors of a page's headings, as the website makes them.
function anchors(file: string): Set<string> {
  return new Set(
    [...prose(file).matchAll(/^#+ (.*)$/gm)].map(([, heading]) =>
      heading
        .replace(/`/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s/g, '-'),
    ),
  );
}

// Every page shipped, the API reference's included, by its path without
// `.md`.
function shippedPages(): string[] {
  return fs
    .readdirSync(output, {recursive: true, encoding: 'utf8'})
    .filter(file => file.endsWith('.md'))
    .map(file => file.slice(0, -'.md'.length));
}

it('indexes every page', () => {
  const index = fs.readFileSync(path.join(output, 'index.md'), 'utf8');
  for (const page of pages) {
    assert.ok(fs.existsSync(path.join(output, `${page}.md`)), `${page}.md is missing`);
    assert.ok(index.includes(`](${page}.md)`), `the index does not list ${page}`);
  }
});

it('is plain Markdown', () => {
  for (const page of shippedPages()) {
    const text = prose(path.join(output, `${page}.md`));
    assert.doesNotMatch(text, /^import /m, `${page} keeps an import`);
    assert.doesNotMatch(text, /<(Screenshot|SupportTable)\b/, `${page} keeps a component`);
    assert.doesNotMatch(text, /\]\(\//, `${page} keeps a website link`);
  }
});

it('ships the API reference, listed in the index', () => {
  const index = fs.readFileSync(path.join(output, 'index.md'), 'utf8');
  assert.match(index, /^## API$/m);
  assert.ok(index.includes('](api/router.md)'), 'the index does not list the router');
  assert.ok(fs.existsSync(path.join(output, 'api/router/link.md')));
});

it('links to pages and headings that are there', () => {
  for (const page of shippedPages()) {
    const file = path.join(output, `${page}.md`);
    for (const [, target] of prose(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/.test(target)) {
        continue;
      }
      const [relative, anchor] = target.split('#');
      const linked = relative === '' ? file : path.resolve(path.dirname(file), relative);
      assert.ok(fs.existsSync(linked), `${page} links to ${target}, which does not ship`);
      if (anchor != null) {
        assert.ok(
          anchors(linked).has(anchor),
          `${page} links to ${target}, which has no such heading`,
        );
      }
    }
  }
});

it('has the support table', () => {
  assert.match(
    fs.readFileSync(path.join(output, 'reference/components.md'), 'utf8'),
    /^\| View \| Supported \|/m,
  );
});
