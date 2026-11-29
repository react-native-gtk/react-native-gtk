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

export class Stylesheet {
  readonly name: string;
  private readonly root: postcss.Root;

  // `name` says which stylesheet it is, in errors.
  constructor(name: string, css: string) {
    this.name = name;
    this.root = postcss.parse(css);
  }

  // The rules that apply in `variant`, in the order they cascade.
  private rules(variant: Variant): Rule[] {
    const rules: Rule[] = [];
    const visit = (nodes: ChildNode[]) => {
      for (const node of nodes) {
        if (node.type === 'rule') {
          rules.push(node);
        } else if (node.type === 'atrule' && node.name === 'media') {
          if (matchesMedia(node.params, variant)) {
            visit((node as AtRule).nodes ?? []);
          }
        }
      }
    };
    visit(this.root.nodes);
    return rules;
  }

  // What the rules for exactly `selector` declare in `variant`, the later
  // winning, as they are written. A selector no rule has is an error.
  declarations(selector: string, variant: Variant): Map<string, string> {
    const declared = new Map<string, string>();
    let found = false;
    for (const rule of this.rules(variant)) {
      if (!postcss.list.comma(rule.selector).includes(selector)) {
        continue;
      }
      found = true;
      rule.each(node => {
        if (node.type === 'decl') {
          declared.set(node.prop, node.value);
        }
      });
    }
    if (!found) {
      throw new Error(`${this.name} has no rule for ${selector}.`);
    }
    return declared;
  }

  // One property of `selector` in `variant`, which must be set, with the
  // variables it uses replaced by their values.
  value(selector: string, property: string, variant: Variant): string {
    const value = this.declarations(selector, variant).get(property);
    if (value == null) {
      throw new Error(`${this.name}'s ${selector} sets no ${property} (${variantName(variant)}).`);
    }
    const variables = this.declarations(':root', variant);
    const resolve = (text: string, seen: string[]): string =>
      text.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, name: string) => {
        const resolved = variables.get(name);
        if (resolved == null || seen.includes(name)) {
          throw new Error(`${this.name} has no value for ${name}, which ${selector} uses.`);
        }
        return resolve(resolved, [...seen, name]);
      });
    return resolve(value, []);
  }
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
