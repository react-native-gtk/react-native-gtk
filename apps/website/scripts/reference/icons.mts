/**
 * The icons package's icons, for the API reference's gallery: each icon's
 * SVG, read back from the GResource its module has, made for a browser.
 */

import zlib from 'node:zlib';

import {type CustomPlugin, optimize} from 'svgo';

export type GalleryIcon = {
  name: string;
  component: string;
  keywords: string;
  svg: string;
};

// The SVG in an icon's GResource, in base64: a GVDB file whose one value is
// the icon's file, a GVariant `(uuay)` of its size, its flags and its bytes,
// which zlib compressed when the flags' first bit is set.
export function resourceSvg(base64: string): string {
  const file = Buffer.from(base64, 'base64');
  if (file.subarray(0, 8).toString('latin1') !== 'GVariant') {
    throw new Error("It isn't a GResource");
  }
  // The header gives the root hash table's start and end, then the table its
  // bloom filter's and buckets' sizes, after which its items are 24 bytes
  // each: a hash, a parent, a key's start and size, a type, and a value's
  // start and end.
  const root = file.readUInt32LE(16);
  const end = file.readUInt32LE(20);
  const bloomWords = file.readUInt32LE(root) & ((1 << 27) - 1);
  const buckets = file.readUInt32LE(root + 4);
  for (let item = root + 8 + (bloomWords + buckets) * 4; item + 24 <= end; item += 24) {
    const keyStart = file.readUInt32LE(item + 8);
    const key = file.subarray(keyStart, keyStart + file.readUInt16LE(item + 12)).toString();
    if (String.fromCharCode(file[item + 14]) !== 'v' || !key.endsWith('.svg')) {
      continue;
    }
    const value = file.subarray(file.readUInt32LE(item + 16), file.readUInt32LE(item + 20));
    const bytes = value.subarray(8);
    return ((value.readUInt32LE(4) & 1) !== 0 ? zlib.inflateSync(bytes) : bytes).toString();
  }
  throw new Error('The GResource has no SVG');
}

// What GTK's SVG names a color by, as the page's CSS has it.
const COLORS = new Set(['success', 'warning', 'error', 'accent']);
const BLACK = /#000000\b|#000\b|rgb\(0,\s*0,\s*0\)|\bblack\b/g;

// GTK's SVG as a browser's: the shapes of the icon's first state, painted
// in the text color, or the page's color of a name, without GTK's own
// attributes.
const forBrowser: CustomPlugin = {
  name: 'forBrowser',
  fn: () => {
    let state: string | null = null;
    return {
      element: {
        enter(node, parentNode) {
          const {attributes} = node;
          if (node.name === 'svg' && attributes['gpa:state-names'] != null) {
            const names = attributes['gpa:state-names'].split(/\s+/).filter(Boolean);
            state = names[Number(attributes['gpa:state'] ?? 0)] ?? names[0] ?? null;
          }
          const states = attributes['gpa:states'];
          if (states != null && state != null && !states.split(/\s+/).includes(state)) {
            parentNode.children = parentNode.children.filter(child => child !== node);
            return;
          }
          const styles: string[] = [];
          for (const paint of ['fill', 'stroke']) {
            // Or a paint server GTK names, with what other renderers use.
            const color =
              attributes[`gpa:${paint}`] ?? attributes[paint]?.match(/^url\(#gpa:(\w+)\)/)?.[1];
            if (color == null) {
              continue;
            }
            if (color === 'foreground') {
              attributes[paint] = 'currentColor';
            } else if (COLORS.has(color)) {
              delete attributes[paint];
              styles.push(`${paint}:var(--rngtk-icon-${color})`);
            } else {
              attributes[paint] = color;
            }
          }
          if (styles.length > 0) {
            attributes.style = [attributes.style, ...styles].filter(Boolean).join(';');
          }
          // A symbolic icon paints what's black in the foreground color.
          for (const name of ['fill', 'stroke', 'style']) {
            if (attributes[name] != null) {
              attributes[name] = attributes[name].replace(BLACK, 'currentColor');
            }
          }
          for (const name of Object.keys(attributes)) {
            if (name.startsWith('gpa:') || name === 'xmlns:gpa' || name === 'class') {
              delete attributes[name];
            }
          }
        },
      },
    };
  },
};

// An icon's SVG, made for a browser, inline in a page of others: its IDs
// are its own, and its size is the page's.
export function browserSvg(svg: string, name: string): string {
  return optimize(svg, {
    multipass: true,
    plugins: [
      forBrowser,
      'preset-default',
      'removeDimensions',
      'removeTitle',
      'removeXMLNS',
      {name: 'prefixIds', params: {prefix: name, delim: '-'}},
    ],
  }).data;
}

// An icon of the package's icons.json, with its SVG, from its module's
// source.
export function galleryIcon(
  {name, component, keywords}: {name: string; component: string; keywords: string},
  module: string,
): GalleryIcon {
  const base64 = module.match(/createIcon\("[^"]*", "([^"]*)"/)?.[1];
  if (base64 == null) {
    throw new Error(`${name}'s module has no GResource`);
  }
  return {name, component, keywords, svg: browserSvg(resourceSvg(base64), name)};
}
