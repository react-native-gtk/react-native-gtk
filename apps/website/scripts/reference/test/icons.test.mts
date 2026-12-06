// The gallery's icons: each read back from its module's GResource, and made
// for a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';

import {browserSvg, galleryIcon, resourceSvg} from '../icons.mts';

const ICONS = path.resolve(import.meta.dirname, '../../../../../packages/icons');
const module = (name: string) =>
  fs.readFileSync(path.join(ICONS, 'src/icons', `${name}.js`), 'utf8');

// An SVG as GTK's has it, with its states.
const gtkSvg = (shapes: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:gpa="https://www.gtk.org/grappa" gpa:version="1" gpa:state-names="outline filled" gpa:state="0" width="16" height="16">${shapes}</svg>`;

describe('icons', () => {
  it("reads an icon's SVG from its module's GResource", () => {
    const base64 = module('star').match(/createIcon\("star", "([^"]*)"/)![1];
    assert.match(resourceSvg(base64), /^<svg [^>]*gpa:state-names="outline filled empty"/);
  });

  it('makes every icon of icons.json', () => {
    const icons = JSON.parse(fs.readFileSync(path.join(ICONS, 'icons.json'), 'utf8'));
    for (const icon of icons) {
      const {svg} = galleryIcon(icon, module(icon.name));
      assert.match(svg, /^<svg [^>]*viewBox="0 0 16 16"/, icon.name);
      assert.doesNotMatch(svg, /gpa:|class=|#000\b/, icon.name);
    }
  });

  it("keeps the shapes of the icon's first state", () => {
    const svg = browserSvg(
      gtkSvg(
        '<path d="M1 1h1" stroke="red" stroke-width="1" gpa:states="outline"/>' +
          '<path d="M2 2h1" stroke="red" stroke-width="2" gpa:states="filled"/>' +
          '<path d="M3 3h1" stroke="red" stroke-width="3"/>',
      ),
      'test',
    );
    assert.match(svg, /d="M1 1h1"/);
    assert.doesNotMatch(svg, /M2 2h1/);
    assert.match(svg, /d="M3 3h1"/);
  });

  it('paints the foreground in the text color, and named colors in the page’s', () => {
    const svg = browserSvg(
      gtkSvg(
        '<path d="M1 1h1" stroke-width="1" stroke="rgb(0,0,0)" gpa:stroke="foreground"/>' +
          '<path d="M2 2h1" gpa:fill="success"/>' +
          '<path d="M3 3h1" stroke-width="3" stroke="url(#gpa:foreground) rgb(0,0,0)"/>' +
          '<path d="M4 4h1" stroke-width="4" stroke="#000"/>',
      ),
      'test',
    );
    assert.equal((svg.match(/stroke="currentColor"/g) ?? []).length, 3);
    assert.match(svg, /fill:var\(--rngtk-icon-success\)/);
  });

  it("prefixes an icon's IDs with its name", () => {
    const svg = browserSvg(
      gtkSvg('<mask id="m"><path d="M0 0h16v16H0z"/></mask><path d="M1 1h1" mask="url(#m)"/>'),
      'star',
    );
    const id = svg.match(/ id="([^"]*)"/)?.[1];
    assert.match(id ?? '', /^star-/);
    assert.match(svg, new RegExp(`url\\(#${id}\\)`));
  });
});
