// Generates the package's icons from GNOME's Icon Development Kit:
//
//   git clone https://gitlab.gnome.org/Teams/Design/icon-development-kit.git
//   node packages/icons/scripts/generate.mts icon-development-kit
//
// Each icon keeps the kit's name, and its component is that name in PascalCase,
// with Icon at the end. In the icon theme, it's that name with -symbolic at the
// end, as GNOME's apps name theirs: GTK colors it as a symbolic icon, and a
// theme's own icon of that name is never a colored one. Each is compiled to a
// GResource, which GTK's icon theme reads from memory, so this needs
// glib-compile-resources, though apps don't.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {optimize} from 'svgo';

const PACKAGE = path.resolve(import.meta.dirname, '..');
const MODULES = path.join(PACKAGE, 'src/icons');
// As kIconsResourcePath in the host's SvgComponentView.h.
const RESOURCE_PREFIX = '/org/reactnativegtk/icons';

// What can't name a component.
const SYMBOLS: Record<string, string> = {
  '□': 'square',
  '△': 'triangle',
  '○': 'circle',
  '⨯': 'cross',
};
const LEADING_DIGITS: Record<string, string> = {'3d': 'three-d'};

const kit = process.argv[2];
if (kit == null) {
  throw new Error('Usage: generate.mts <the Icon Development Kit>');
}

const iconName = (file: string) =>
  path.basename(file, '.svg').replace(/[□△○⨯]/g, symbol => SYMBOLS[symbol]);

function componentName(name: string) {
  const words = name.replace(/^\d\w*/, digits => LEADING_DIGITS[digits] ?? '').split('-');
  const pascal = words.map(word => word.charAt(0).toUpperCase() + word.slice(1)).join('');
  if (!/^[A-Z][A-Za-z0-9]*$/.test(pascal)) {
    throw new Error(`The icon ${name} has no component name: ${pascal}`);
  }
  return `${pascal}Icon`;
}

// The kit's exporter leaves these on <defs>, which GTK reports it doesn't handle.
const removeDefsExtensions = {
  name: 'removeDefsExtensions',
  fn: () => ({
    element: {
      enter(node: {name: string; attributes: Record<string, string>}) {
        if (node.name === 'defs') {
          for (const attribute of Object.keys(node.attributes)) {
            if (attribute.startsWith('gpa:')) {
              delete node.attributes[attribute];
            }
          }
        }
      },
    },
  }),
};

// Only what GTK has no use for. SVGO's other plugins, its default preset among
// them, would merge or rewrite paths, and drop the gpa: attributes that give an
// icon its states and animations.
function strip(svg: string) {
  return optimize(svg, {
    multipass: false,
    plugins: ['removeMetadata', 'removeEditorsNSData', removeDefsExtensions, 'removeUnusedNS'],
  }).data;
}

// The icon, as a compressed GResource in base64.
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'icons-'));
fs.mkdirSync(path.join(work, 'scalable/actions'), {recursive: true});
function compile(name: string, svg: string) {
  const file = `scalable/actions/${name}-symbolic.svg`;
  fs.writeFileSync(path.join(work, file), svg);
  fs.writeFileSync(
    path.join(work, 'icon.gresource.xml'),
    `<gresources><gresource prefix="${RESOURCE_PREFIX}"><file compressed="true">${file}</file></gresource></gresources>`,
  );
  execFileSync('glib-compile-resources', ['--target=icon.gresource', 'icon.gresource.xml'], {
    cwd: work,
  });
  fs.rmSync(path.join(work, file));
  return fs.readFileSync(path.join(work, 'icon.gresource')).toString('base64');
}

const decodeEntities = (text: string) =>
  text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const files = fs
  .readdirSync(path.join(kit, 'icons'))
  .filter(file => file.endsWith('.svg'))
  .sort();

fs.rmSync(MODULES, {recursive: true, force: true});
fs.mkdirSync(MODULES);

const components = new Map<string, string>();
const icons: {name: string; component: string; keywords: string; states: string[]}[] = [];
for (const file of files) {
  const name = iconName(file);
  const component = componentName(name);
  const other = components.get(component);
  if (other != null) {
    throw new Error(`The icons ${other} and ${name} are both ${component}.`);
  }
  components.set(component, name);
  const svg = fs.readFileSync(path.join(kit, 'icons', file), 'utf8');
  const keywords = decodeEntities(svg.match(/<rdf:li>([^<]*)<\/rdf:li>/)?.[1] ?? '');
  const states =
    svg
      .match(/gpa:state-names="([^"]*)"/)?.[1]
      .split(/\s+/)
      .filter(Boolean) ?? [];
  // Each on its own, for what imports only the icons it uses (babel.js).
  fs.writeFileSync(
    path.join(MODULES, `${name}.js`),
    `import createIcon from '../createIcon';\n\nexport default createIcon(${JSON.stringify(name)}, ${JSON.stringify(compile(name, strip(svg)))}, ${JSON.stringify(states)});\n`,
  );
  icons.push({name, component, keywords, states});
}

fs.rmSync(work, {recursive: true});

const commit = execFileSync('git', ['-C', kit, 'rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim();

fs.writeFileSync(
  path.join(PACKAGE, 'src/icons.js'),
  `// Generated by scripts/generate.mts from GNOME's Icon Development Kit,
// ${commit}.
//
// Every icon, for what imports them without babel.js, which puts them all in the
// app's bundle. Metro's config applies it with withIcons, as the platform's
// default does.
if (__DEV__) {
  console.warn(
    'Something imports all of @react-native-gtk/icons, which adds them all to ' +
      'the app. Import the icons by name, with Metro\\'s config from ' +
      "@react-native-gtk/gtk/metro-config, or withIcons from '@react-native-gtk/icons/metro'.",
  );
}

${icons
  .map(({name, component}) => `export {default as ${component}} from './icons/${name}';`)
  .join('\n')}
`,
);

fs.writeFileSync(
  path.join(PACKAGE, 'src/icons.d.ts'),
  `// Generated by scripts/generate.mts.
import type {IconComponent} from './createIcon';

${icons
  .map(
    ({component, states}) =>
      `export const ${component}: IconComponent<${states.map(state => JSON.stringify(state)).join(' | ') || 'string'}>;`,
  )
  .join('\n')}
`,
);

// To search them, by what they show.
fs.writeFileSync(path.join(PACKAGE, 'icons.json'), `${JSON.stringify(icons, null, 1)}\n`);

fs.copyFileSync(path.join(kit, 'COPYING.md'), path.join(PACKAGE, 'LICENSE-icons.md'));

console.log(`${icons.length} icons, from ${commit}.`);
