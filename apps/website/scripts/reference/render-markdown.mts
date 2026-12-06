/**
 * The API reference's pages as plain Markdown, for the docs the platform
 * package ships for apps (packages/gtk/scripts/docs.mts): props as tables,
 * and no screenshots.
 */

import type {Page} from './plan.mts';
import {buildReference} from './reference.mts';
import type {Card, Dialect, RenderedProp, TypePart} from './render.mts';

const cell = (text: string) => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ');

const typeText = (parts: TypePart[]) =>
  parts.map(part => (typeof part === 'string' ? part : part[0])).join('');

const KINDS: Record<string, string> = {
  component: 'Component',
  hook: 'Hook',
  function: 'Function',
  class: 'Class',
  object: 'Object',
  type: 'Type',
  external: 'External',
};

export const markdownDialect: Dialect = {
  // The shipped docs' writer takes the title and description from here.
  frontMatter: () => '',
  prose: markdown => markdown,
  meta(kind, page) {
    return page == null ? `*${KINDS[kind]}*` : `*${KINDS[kind]}* of \`${page.package.name}\`.`;
  },
  window: () => '',
  signature: code => `\`\`\`ts\n${code}\n\`\`\``,
  props(props: RenderedProp[]) {
    return [
      '| Name | Type | Default | |',
      '| --- | --- | --- | --- |',
      ...props.map(
        prop =>
          `| \`${prop.name}\`${prop.required ? ' (required)' : ''} | \`${cell(typeText(prop.type))}\` | ${prop.default != null ? `\`${cell(prop.default)}\`` : ''} | ${cell(prop.description)} |`,
      ),
    ].join('\n');
  },
  // Its summary is the page's description, which the writer puts under the
  // title.
  header(page: Page) {
    const blocks = [
      `\`\`\`sh\nnpm install ${page.package.name}\n\`\`\``,
      `\`\`\`tsx\nimport ${page.config.imports} from '${page.package.name}';\n\`\`\``,
    ];
    if (page.config.guide != null) {
      blocks.push(`See [its guide](${page.config.guide}).`);
    }
    return blocks.join('\n\n');
  },
  cards(cards: Card[]) {
    return cards
      .map(card => `- [\`${card.name}\`](${card.href})${card.summary ? `: ${card.summary}` : ''}`)
      .join('\n');
  },
  gallery() {
    return '';
  },
};

export type MarkdownPage = {path: string; title: string; description: string; body: string};

// The reference's pages, as Markdown, with the errors found writing them.
export function markdownPages(): {pages: MarkdownPage[]; errors: string[]} {
  const {plan, pages, errors} = buildReference(markdownDialect);
  return {
    pages: plan.pages.map(page => ({
      path: page.path,
      title: page.title,
      description: page.description,
      body: pages.get(page.path)!.trim(),
    })),
    errors,
  };
}
