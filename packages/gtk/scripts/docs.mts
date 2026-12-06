/**
 * Copies the website's docs for apps into the package, as docs/, in Markdown,
 * so an app's agent reads the docs of the version it has installed
 * (node_modules/@react-native-gtk/gtk/docs/index.md), as its AGENTS.md says.
 * Runs as the package is packed.
 *
 * The pages are the website's own, apps/website/src/content/docs, made plain
 * Markdown: a title and description from their front matter, without MDX's
 * imports and screenshots, with the support table written out, and with links
 * between them made relative files. Links to pages that do not ship, the
 * repository's own, become their text.
 *
 * Usage: node scripts/docs.mts [OUTPUT_DIR]
 */

import fs from 'node:fs';
import path from 'node:path';

const PACKAGE_DIR = path.resolve(import.meta.dirname, '..');
const WEBSITE_DIR = path.resolve(PACKAGE_DIR, '../../apps/website');
const DOCS_DIR = path.join(WEBSITE_DIR, 'src/content/docs');

// The pages an app's developer, or agent, needs, in the index's order, by
// section.
export const PAGES: [string, string[]][] = [
  [
    'Getting started',
    ['getting-started/introduction', 'getting-started/quick-start', 'getting-started/roadmap'],
  ],
  [
    'Guides',
    [
      'guides/adwaita',
      'guides/navigation',
      'guides/routing',
      'guides/icons',
      'guides/file-system',
      'guides/portals',
      'guides/video',
      'guides/flatpak',
      'guides/testing-apps',
      'guides/native-packages',
    ],
  ],
  [
    'Reference',
    [
      'reference/app-json',
      'reference/components',
      'architecture/accessibility',
      'architecture/native-extensions',
    ],
  ],
];

type Page = {title: string; description: string; body: string};

// A page's source, .md or .mdx.
function sourceOf(page: string): string {
  for (const extension of ['.md', '.mdx']) {
    const file = path.join(DOCS_DIR, `${page}${extension}`);
    if (fs.existsSync(file)) {
      return file;
    }
  }
  throw new Error(`The website has no page ${page}`);
}

// The support table, as the website's SupportTable component shows it.
function supportTable(): string {
  const support: {name: string; status: string; notes: string}[] = JSON.parse(
    fs.readFileSync(path.join(WEBSITE_DIR, 'src/data/support.json'), 'utf8'),
  );
  const labels: Record<string, string> = {supported: 'Supported', planned: 'Planned'};
  const cell = (text: string) => text.replaceAll('|', '\\|');
  return [
    '| Feature | Status | Notes |',
    '| --- | --- | --- |',
    ...support.map(
      feature => `| ${cell(feature.name)} | ${labels[feature.status]} | ${cell(feature.notes)} |`,
    ),
  ].join('\n');
}

// `href`, a link of the website's in `page`, as a relative file, or null for
// a page that does not ship.
function relativeLink(page: string, href: string, shipped: Set<string>): string | null {
  const match = /^\/([^#]*?)\/?(#.*)?$/.exec(href);
  if (match == null) {
    return href;
  }
  const [, target, anchor = ''] = match;
  if (!shipped.has(target)) {
    return null;
  }
  return `${path.relative(path.dirname(page), target)}.md${anchor}`;
}

// `text` with each link of the website's in it made relative, or its text,
// but for what inline code shows.
function convertLinks(page: string, text: string, shipped: Set<string>): string {
  const code = [...text.matchAll(/`[^`]*`/g)].map(match => [
    match.index,
    match.index + match[0].length,
  ]);
  return text.replace(
    /\[((?:`[^`]*`|[^\]`])*)\]\((\/[^)\s]*)\)/g,
    (link: string, label: string, href: string, offset: number) => {
      if (code.some(([start, end]) => offset > start && offset < end)) {
        return link;
      }
      const target = relativeLink(page, href, shipped);
      return target == null ? label : `[${label}](${target})`;
    },
  );
}

// A page, made plain Markdown.
export function convertPage(page: string, source: string, shipped: Set<string>): Page {
  const frontMatter = /^---\n([\s\S]*?)\n---\n/.exec(source);
  if (frontMatter == null) {
    throw new Error(`${page} has no front matter`);
  }
  const field = (name: string) =>
    new RegExp(`^${name}: (.*)$`, 'm').exec(frontMatter[1])?.[1].trim() ?? '';
  const lines = source.slice(frontMatter[0].length).split('\n');
  const body: string[] = [];
  // The prose since the last code block, whose links, which may wrap onto
  // the next line, are converted together.
  let prose: string[] = [];
  const endProse = () => {
    body.push(convertLinks(page, prose.join('\n'), shipped));
    prose = [];
  };
  let inCode = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (!inCode) {
        endProse();
      }
      inCode = !inCode;
      body.push(line);
    } else if (inCode) {
      body.push(line);
    } else if (line.trim() === '<SupportTable />') {
      prose.push(supportTable());
    } else if (!/^import .* from '.*';$/.test(line) && !/^<Screenshot .*\/>$/.test(line.trim())) {
      prose.push(line);
    }
  }
  endProse();
  return {
    title: field('title'),
    description: field('description'),
    // Without the blank lines that what was removed left.
    body: body
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  };
}

function main() {
  const output = path.resolve(process.argv[2] ?? path.join(PACKAGE_DIR, 'docs'));
  const shipped = new Set(PAGES.flatMap(([, pages]) => pages));
  fs.rmSync(output, {recursive: true, force: true});
  const index = [
    '# React Native GTK',
    '',
    "The docs of this version of React Native GTK, for apps. React Native's own API is " +
      "documented at https://reactnative.dev; these pages say what is GTK's.",
  ];
  for (const [section, pages] of PAGES) {
    index.push('', `## ${section}`, '');
    for (const page of pages) {
      const {title, description, body} = convertPage(
        page,
        fs.readFileSync(sourceOf(page), 'utf8'),
        shipped,
      );
      const file = path.join(output, `${page}.md`);
      fs.mkdirSync(path.dirname(file), {recursive: true});
      fs.writeFileSync(file, `# ${title}\n\n${description}\n\n${body}\n`);
      index.push(`- [${title}](${page}.md): ${description}`);
    }
  }
  fs.writeFileSync(path.join(output, 'index.md'), `${index.join('\n')}\n`);
  console.log(`Wrote the docs to ${path.relative(process.cwd(), output) || '.'}.`);
}

if (import.meta.main) {
  main();
}
