/**
 * Reads the values a GTK stylesheet gives, for the generators that turn them
 * into the packages' generated styles: the stylesheets as the libraries ship
 * them, as GResources, in the GNOME SDK the platform targets.
 *
 * A stylesheet is read for one variant at a time, light or dark and with high
 * contrast or not, as GTK's media queries pick its rules. Only what GTK's and
 * libadwaita's stylesheets use is understood; anything else is an error, so a
 * change in them fails the generators rather than giving a wrong value.
 */

import childProcess from 'node:child_process';

import postcss, {type AtRule, type ChildNode, type Rule} from 'postcss';

import {RUNTIME_VERSION, flatpakCommand} from '../cli/flatpak/sdk.js';

// Where the SDK's libraries are.
const LIBRARY_DIR = '/usr/lib/x86_64-linux-gnu';

export type Variant = {dark: boolean; highContrast: boolean};

export const VARIANTS: Variant[] = [
  {dark: false, highContrast: false},
  {dark: true, highContrast: false},
  {dark: false, highContrast: true},
  {dark: true, highContrast: true},
];

export const variantName = ({dark, highContrast}: Variant) =>
  `${dark ? 'dark' : 'light'}${highContrast ? ', high contrast' : ''}`;

// Runs a command in the GNOME SDK: what it prints.
function inSdk(command: string, ...args: string[]) {
  const flatpak = flatpakCommand();
  return childProcess.execFileSync(
    flatpak[0],
    [
      ...flatpak.slice(1),
      'run',
      `--command=${command}`,
      `org.gnome.Sdk//${RUNTIME_VERSION}`,
      ...args,
    ],
    {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024},
  );
}

// A library's version in the SDK, by its pkg-config name, such as
// libadwaita-1.
export const sdkVersion = (module: string) => inSdk('pkg-config', '--modversion', module).trim();

// A stylesheet a library has as a GResource, such as libadwaita's
// /org/gnome/Adwaita/styles/gtk.css.
export const sdkResource = (library: string, resource: string) =>
  inSdk('gresource', 'extract', `${LIBRARY_DIR}/${library}`, resource);

// Where the generated files say their values come from.
export const sdkName = () => `GNOME ${RUNTIME_VERSION}'s SDK`;

// A media query's condition, as GTK's stylesheets write them:
// (prefers-color-scheme: dark), (prefers-contrast: more), and not, and, or
// of those.
function matchesMedia(condition: string, variant: Variant): boolean {
  const tokens = condition.match(/\(|\)|[^\s():]+(?:\s*:\s*[^\s()]+)?/g) ?? [];
  let position = 0;
  const fail = () => {
    throw new Error(`A media query the stylesheet reader doesn't know: @media ${condition}`);
  };
  const next = () => tokens[position++] ?? fail();
  const feature = (text: string) => {
    const [name, value] = text.split(':').map(part => part.trim());
    if (name === 'prefers-color-scheme' && (value === 'dark' || value === 'light')) {
      return variant.dark === (value === 'dark');
    }
    if (name === 'prefers-contrast' && value === 'more') {
      return variant.highContrast;
    }
    return fail();
  };
  const term = (): boolean => {
    const token = next();
    if (token === 'not') {
      return !term();
    }
    if (token !== '(') {
      return fail();
    }
    const inner = tokens[position]?.includes(':') ? feature(next()) : expression();
    if (next() !== ')') {
      fail();
    }
    return inner;
  };
  const expression = (): boolean => {
    let value = term();
    while (tokens[position] === 'and' || tokens[position] === 'or') {
      const operator = next();
      const right = term();
      value = operator === 'and' ? value && right : value || right;
    }
    return value;
  };
  const value = expression();
  if (position !== tokens.length) {
    fail();
  }
  return value;
}

// A color, as its components from 0 to 1.
export type RGBA = [red: number, green: number, blue: number, alpha: number];

// What a color in a stylesheet is: fixed; one the stylesheet leaves to its
// library at runtime, such as libadwaita's accent; libadwaita's standalone
// version of another, as adw_rgba_to_standalone makes it; or one that
// depends on the color of the text it is drawn with, which no table has.
export type ThemeColor =
  | {kind: 'fixed'; rgba: RGBA}
  | {kind: 'runtime'; name: string}
  | {kind: 'standalone'; of: ThemeColor}
  | {kind: 'current'};

// The colors a stylesheet names but leaves to its library, by their
// @define-color name.
export type RuntimeColors = Record<string, ThemeColor>;

// CSS's and GTK's functions that make colors: the reader knows some.
const COLOR_FUNCTIONS = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
  'color-mix',
  'alpha',
  'shade',
  'mix',
  'lighter',
  'darker',
]);

const KEYWORDS: Record<string, RGBA> = {
  white: [1, 1, 1, 1],
  black: [0, 0, 0, 1],
  transparent: [0, 0, 0, 0],
};

// libadwaita's standalone colors' lightness, which adw_rgba_to_standalone
// clamps the same way: at most 0.5 on light backgrounds, at least 0.85 on
// dark ones.
const STANDALONE_LIGHTNESS = {light: 'min(l, 0.5)', dark: 'max(l, 0.85)'};

function hexColor(hex: string): RGBA {
  const digits = hex.length <= 4 ? [...hex].map(digit => digit + digit) : hex.match(/../g)!;
  const [red, green, blue, alpha = 255] = digits.map(pair => parseInt(pair, 16));
  return [red / 255, green / 255, blue / 255, alpha / 255];
}

// A channel of rgb(): a number of 255, or a percentage.
const channel = (text: string) =>
  text.endsWith('%') ? Number(text.slice(0, -1)) / 100 : Number(text) / 255;

function rgbColor(text: string, args: string): RGBA {
  const parts = args.includes(',')
    ? postcss.list.comma(args)
    : postcss.list.space(args.replace('/', ' / ')).filter(part => part !== '/');
  if (parts.length !== 3 && parts.length !== 4) {
    throw new Error(`A color the stylesheet reader doesn't know: ${text}`);
  }
  const [red, green, blue] = parts.slice(0, 3).map(channel);
  const alpha = parts[3] == null ? 1 : ratio(parts[3]);
  if ([red, green, blue, alpha].some(Number.isNaN)) {
    throw new Error(`A color the stylesheet reader doesn't know: ${text}`);
  }
  return [red, green, blue, alpha];
}

// color-mix(in srgb, …), as CSS Color 5 defines it: premultiplied by alpha.
function mix(first: RGBA, firstShare: number, second: RGBA, secondShare: number): RGBA {
  const total = firstShare + secondShare;
  const p = firstShare / total;
  const q = secondShare / total;
  const alpha = first[3] * p + second[3] * q;
  const component = (index: number) =>
    alpha === 0 ? 0 : (first[index] * first[3] * p + second[index] * second[3] * q) / alpha;
  return [component(0), component(1), component(2), alpha * Math.min(total, 1)];
}

export class Stylesheet {
  readonly name: string;
  private readonly root: postcss.Root;

  // `name` says which stylesheet it is, in errors.
  constructor(name: string, css: string) {
    this.name = name;
    this.root = postcss.parse(css);
  }

  // The rules and the @define-color at-rules that apply in `variant`, in the
  // order they cascade.
  private nodes(variant: Variant): (Rule | AtRule)[] {
    const nodes: (Rule | AtRule)[] = [];
    const visit = (children: ChildNode[]) => {
      for (const node of children) {
        if (node.type === 'rule') {
          nodes.push(node);
        } else if (node.type === 'atrule' && node.name === 'define-color') {
          nodes.push(node);
        } else if (node.type === 'atrule' && node.name === 'media') {
          if (matchesMedia(node.params, variant)) {
            visit(node.nodes ?? []);
          }
        }
      }
    };
    visit(this.root.nodes);
    return nodes;
  }

  // What the rules for exactly `selector` declare in `variant`, the later
  // winning, as they are written. A selector no rule has is an error.
  declarations(selector: string, variant: Variant): Map<string, string> {
    const declared = new Map<string, string>();
    let found = false;
    for (const node of this.nodes(variant)) {
      if (node.type !== 'rule' || !postcss.list.comma(node.selector).includes(selector)) {
        continue;
      }
      found = true;
      node.each(child => {
        if (child.type === 'decl') {
          declared.set(child.prop, child.value);
        }
      });
    }
    if (!found) {
      throw new Error(`${this.name} has no rule for ${selector}.`);
    }
    return declared;
  }

  // The colors @define-color names in `variant`, as they are written.
  definedColors(variant: Variant): Map<string, string> {
    const colors = new Map<string, string>();
    for (const node of this.nodes(variant)) {
      if (node.type === 'atrule') {
        const [name, ...value] = postcss.list.space(node.params);
        colors.set(name, value.join(' '));
      }
    }
    return colors;
  }

  // `text` with the variables it uses replaced by their values in `variant`.
  private resolveVariables(text: string, variant: Variant, what: string): string {
    if (!text.includes('var(')) {
      return text;
    }
    const variables = this.declarations(':root', variant);
    const resolve = (value: string, seen: string[]): string =>
      value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, name: string) => {
        const resolved = variables.get(name);
        if (resolved == null || seen.includes(name)) {
          throw new Error(`${this.name} has no value for ${name}, which ${what} uses.`);
        }
        return resolve(resolved, [...seen, name]);
      });
    return resolve(text, []);
  }

  // One property of `selector` in `variant`, which must be set, with the
  // variables it uses replaced by their values.
  value(selector: string, property: string, variant: Variant): string {
    const value = this.declarations(selector, variant).get(property);
    if (value == null) {
      throw new Error(`${this.name}'s ${selector} sets no ${property} (${variantName(variant)}).`);
    }
    return this.resolveVariables(value, variant, selector);
  }

  // What the color `text` is in `variant`, or null for what isn't a color,
  // such as a length. `runtime` has the colors the stylesheet leaves to its
  // library. What the reader doesn't know is an error.
  color(text: string, variant: Variant, runtime: RuntimeColors = {}): ThemeColor | null {
    const defined = this.definedColors(variant);
    const evaluate = (value: string, seen: string[]): ThemeColor | null => {
      const trimmed = this.resolveVariables(value, variant, text).trim();
      if (trimmed.startsWith('@')) {
        const name = trimmed.slice(1);
        if (seen.includes(name)) {
          throw new Error(`${this.name}'s @${name} refers to itself.`);
        }
        const definition = defined.get(name);
        if (definition != null) {
          return evaluate(definition, [...seen, name]);
        }
        if (runtime[name] != null) {
          return runtime[name];
        }
        throw new Error(`${this.name} defines no @${name}.`);
      }
      if (/^#[\da-f]+$/i.test(trimmed)) {
        return {kind: 'fixed', rgba: hexColor(trimmed.slice(1))};
      }
      const keyword = trimmed.toLowerCase();
      if (KEYWORDS[keyword] != null) {
        return {kind: 'fixed', rgba: KEYWORDS[keyword]};
      }
      if (keyword === 'currentcolor') {
        return {kind: 'current'};
      }
      const call = /^([a-z-]+)\((.*)\)$/is.exec(trimmed);
      if (call == null || !COLOR_FUNCTIONS.has(call[1].toLowerCase())) {
        // A length, a number, a font, an expression: not a color.
        return null;
      }
      const [, name, args] = call;
      switch (name.toLowerCase()) {
        case 'rgb':
        case 'rgba':
          return {kind: 'fixed', rgba: rgbColor(trimmed, args)};
        case 'color-mix': {
          const [space, ...parts] = postcss.list.comma(args);
          if (space !== 'in srgb' || parts.length !== 2) {
            throw new Error(`A color-mix the stylesheet reader doesn't know: ${trimmed}`);
          }
          const operands = parts.map(part => {
            const words = postcss.list.space(part);
            const share = words.at(-1)!.endsWith('%') ? ratio(words.pop()!) : null;
            return {color: evaluate(words.join(' '), seen), share};
          });
          if (operands.some(operand => operand.color?.kind === 'current')) {
            return {kind: 'current'};
          }
          const [first, second] = operands;
          if (first.color?.kind !== 'fixed' || second.color?.kind !== 'fixed') {
            throw new Error(`A color-mix of colors that aren't fixed: ${trimmed}`);
          }
          const firstShare = first.share ?? 1 - (second.share ?? 0.5);
          const secondShare = second.share ?? 1 - firstShare;
          return {
            kind: 'fixed',
            rgba: mix(first.color.rgba, firstShare, second.color.rgba, secondShare),
          };
        }
        case 'oklab': {
          const lightness = variant.dark ? STANDALONE_LIGHTNESS.dark : STANDALONE_LIGHTNESS.light;
          const standalone = /^from (.+) (\S+\(l, [\d.]+\)) a b$/.exec(args.trim());
          if (standalone == null || standalone[2] !== lightness) {
            throw new Error(
              `${trimmed} is not libadwaita's standalone color, as adw_rgba_to_standalone ` +
                `makes it with ${lightness} (${variantName(variant)}).`,
            );
          }
          const of = evaluate(standalone[1], seen);
          if (of == null || of.kind === 'current') {
            throw new Error(`A standalone color of what has no fixed color: ${trimmed}`);
          }
          return {kind: 'standalone', of};
        }
        default:
          throw new Error(`A color function the stylesheet reader doesn't know: ${trimmed}`);
      }
    };
    return evaluate(text, []);
  }
}

// A number for C++, as a float, to six places.
export function cppFloat(number: number): string {
  const text = String(Number(number.toFixed(6)));
  return `${text.includes('.') ? text : `${text}.0`}F`;
}

// A color for C++, as GdkRGBA's fields.
export const cppRGBA = (rgba: RGBA) => `{${rgba.map(cppFloat).join(', ')}}`;

// A CSS length in pixels as a number: 16px is 16.
export function pixels(value: string): number {
  const match = /^(-?[\d.]+)px$/.exec(value.trim());
  if (match == null) {
    throw new Error(`Not a length in pixels: ${value}`);
  }
  return Number(match[1]);
}

// A value that must be the same in each of `variants`, each of the
// stylesheet's by default.
export function sameIn<T>(
  read: (variant: Variant) => T,
  what: string,
  variants: Variant[] = VARIANTS,
): T {
  const values = variants.map(read);
  for (const [index, value] of values.entries()) {
    if (JSON.stringify(value) !== JSON.stringify(values[0])) {
      throw new Error(
        `${what} is ${JSON.stringify(values[0])} ${variantName(variants[0])}, but ` +
          `${JSON.stringify(value)} ${variantName(variants[index])}: the generated file ` +
          'needs to tell them apart.',
      );
    }
  }
  return values[0];
}

// A CSS number or percentage as a number: 55% is 0.55.
export function ratio(value: string): number {
  const match = /^(-?[\d.]+)(%?)$/.exec(value.trim());
  if (match == null) {
    throw new Error(`Not a number or a percentage: ${value}`);
  }
  const number = Number(match[1]);
  return match[2] === '%' ? Math.round(number * 1000) / 100000 : number;
}
