/**
 * Writes the API reference's pages for the website: MDX, in
 * src/content/docs/api, git-ignored, with the components of
 * src/components/api. The reference's Astro integration runs it.
 */

import fs from 'node:fs';
import path from 'node:path';

import type {Screenshot} from './pages.mts';
import type {Page} from './plan.mts';
import {buildReference} from './reference.mts';
import type {Card, Dialect, RenderedProp} from './render.mts';

const DOCS = path.resolve(import.meta.dirname, '../../src/content/docs');

// A value as a JSX attribute's expression.
const attribute = (value: unknown) => `{${JSON.stringify(value)}}`;

// Markdown made MDX: braces and `<` outside code are text, not expressions
// and elements.
export function escapeMdx(markdown: string): string {
  let inFence = false;
  return markdown
    .split('\n')
    .map(line => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) {
        return line;
      }
      return line
        .split(/(`[^`]*`)/)
        .map((part, index) =>
          index % 2 === 1 ? part : part.replace(/[{}]/g, '\\$&').replace(/</g, '&lt;'),
        )
        .join('');
    })
    .join('\n');
}

const IMPORTS = [
  "import ExportGrid from '../../../../components/api/ExportGrid.astro';",
  "import ExportMeta from '../../../../components/api/ExportMeta.astro';",
  "import KindBadge from '../../../../components/api/KindBadge.astro';",
  "import PackageHeader from '../../../../components/api/PackageHeader.astro';",
  "import Prop from '../../../../components/api/Prop.astro';",
  "import Props from '../../../../components/api/Props.astro';",
  "import Signature from '../../../../components/api/Signature.astro';",
  "import Window from '../../../../components/api/Window.astro';",
].join('\n');

export const siteDialect: Dialect = {
  frontMatter(page: Page) {
    const lines = ['---', `title: ${JSON.stringify(page.title)}`];
    if (page.description !== '') {
      lines.push(`description: ${JSON.stringify(page.description)}`);
    }
    lines.push('sidebar:');
    if (page.main == null) {
      lines.push('  label: Overview');
    }
    lines.push(`  order: ${page.order}`, '---', '', IMPORTS, '', '');
    return lines.join('\n');
  },
  prose: escapeMdx,
  meta(kind, page) {
    if (page == null) {
      return `<KindBadge kind=${attribute(kind)} />`;
    }
    return `<ExportMeta kind=${attribute(kind)} package=${attribute(page.package.name)} href=${attribute(`/api/${page.config.slug}/`)} />`;
  },
  window(screenshot: Screenshot) {
    const props = [`name=${attribute(screenshot.name)}`, `alt=${attribute(screenshot.alt)}`];
    if (screenshot.dark) {
      props.push('dark');
    }
    if (screenshot.crop != null) {
      props.push(`crop=${attribute(screenshot.crop)}`);
    }
    return `<Window ${props.join(' ')} />`;
  },
  signature(code: string) {
    return `<Signature code=${attribute(code)} />`;
  },
  props(props: RenderedProp[], anchor: string) {
    const rows = props.map(prop => {
      const attributes = [
        `name=${attribute(prop.name)}`,
        `type=${attribute(prop.type)}`,
        `anchor=${attribute(anchor)}`,
      ];
      if (prop.required) {
        attributes.push('required');
      }
      if (prop.default != null) {
        attributes.push(`default=${attribute(prop.default)}`);
      }
      return prop.description === ''
        ? `<Prop ${attributes.join(' ')} />`
        : `<Prop ${attributes.join(' ')}>\n\n${prop.description}\n\n</Prop>`;
    });
    return `<Props>\n${rows.join('\n')}\n</Props>`;
  },
  header(page: Page, summary: string) {
    const guide = page.config.guide != null ? ` guide=${attribute(page.config.guide)}` : '';
    return `<PackageHeader name=${attribute(page.package.name)} imports=${attribute(page.config.imports)}${guide}>\n\n${summary}\n\n</PackageHeader>`;
  },
  cards(cards: Card[]) {
    return `<ExportGrid exports=${attribute(cards)} />`;
  },
  gallery(href: string) {
    return `[The icon gallery](${href}) shows every icon: search by name or keyword, and press one to copy its import.`;
  },
};

// The file of a page: an overview is its directory's index.
function fileOf(page: string, overview: boolean): string {
  return path.join(DOCS, overview ? `${page}/index.mdx` : `${page}.mdx`);
}

// Writes the pages, leaving those that are the same untouched, so that the
// dev server reloads only what changed, and removes those that went.
export function writeSite(): string[] {
  const {plan, pages, errors} = buildReference(siteDialect);
  const output = path.join(DOCS, 'api');
  const written = new Set<string>();
  for (const page of plan.pages) {
    const file = fileOf(page.path, page.main == null);
    written.add(file);
    const text = pages.get(page.path)!;
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
      fs.mkdirSync(path.dirname(file), {recursive: true});
      fs.writeFileSync(file, text);
    }
  }
  if (fs.existsSync(output)) {
    const entries = fs.readdirSync(output, {recursive: true, withFileTypes: true});
    for (const entry of entries) {
      const file = path.join(entry.parentPath, entry.name);
      if (entry.isFile() && !written.has(file)) {
        fs.rmSync(file);
      }
    }
    // The directories left empty, deepest first.
    for (const entry of entries.reverse()) {
      const directory = path.join(entry.parentPath, entry.name);
      if (entry.isDirectory() && fs.readdirSync(directory).length === 0) {
        fs.rmdirSync(directory);
      }
    }
  }
  return errors;
}
