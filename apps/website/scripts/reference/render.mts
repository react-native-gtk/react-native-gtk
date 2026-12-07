/**
 * Writes the API reference's pages, from the page plan, in a dialect: the
 * website's MDX, with its components (render-site.mts), or plain Markdown,
 * for the docs the platform package ships (render-markdown.mts). Both have the
 * same headings, so the same anchors.
 */

import type {Doc, Export, Inherited, Member, Prop, Signature} from './extract.mts';
import {EXTERNAL, INHERITED, type Screenshot} from './pages.mts';
import {type Page, type Plan, plainText, slug} from './plan.mts';

// A type's text, with the names of documented exports in it as links.
export type TypePart = string | [text: string, href: string];

export type Dialect = {
  frontMatter(page: Page): string;
  // Markdown of a doc comment, made safe to write.
  prose(markdown: string): string;
  // What kind of export it is, and, on its own page, its package.
  meta(kind: Export['kind'], page: Page | null): string;
  window(screenshot: Screenshot): string;
  signature(code: string): string;
  props(props: RenderedProp[], anchor: string): string;
  header(page: Page, summary: string): string;
  cards(cards: Card[]): string;
  // A link to the page of the icons, to search and copy, where the site has
  // them.
  gallery(href: string): string;
};

export type RenderedProp = {
  name: string;
  type: TypePart[];
  required: boolean;
  default?: string;
  description: string;
};

export type Card = {
  name: string;
  title?: string;
  href: string;
  summary: string;
  screenshot?: Screenshot;
};

const GROUPS: [Export['kind'], string][] = [
  ['component', 'Components'],
  ['hook', 'Hooks'],
  ['function', 'Functions'],
  ['class', 'Classes'],
  ['object', 'Objects'],
  ['type', 'Types'],
  ['external', 'From other libraries'],
];

class Renderer {
  readonly plan: Plan;
  readonly dialect: Dialect;
  readonly errors: string[];
  // What a page's links are resolved in, for errors.
  where = '';
  // The export the page being written is about, if any.
  subject: Export | null = null;

  constructor(plan: Plan, dialect: Dialect, errors: string[]) {
    this.plan = plan;
    this.dialect = dialect;
    this.errors = errors;
  }

  // A doc comment's Markdown with its `{@link Name}`s as links to where Name
  // is documented, made safe for the dialect.
  text(markdown: string, where = this.where): string {
    const linked = markdown.replace(
      /\{@link\s+([^}\s|]+)\s*(?:\|\s*([^}]*))?\}/g,
      (_link, name: string, label?: string) => {
        const href = this.plan.hrefs.get(name);
        if (href == null) {
          this.errors.push(`${where}: {@link ${name}} names nothing the reference documents`);
          return `\`${name}\``;
        }
        return `[${label?.trim() || `\`${name}\``}](${href})`;
      },
    );
    return this.dialect.prose(linked);
  }

  typeParts(text: string): TypePart[] {
    const parts: TypePart[] = [];
    // Names, outside string literals, of what the reference documents.
    const pattern = /'[^']*'|"[^"]*"|`[^`]*`|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;
    let position = 0;
    for (const match of text.matchAll(pattern)) {
      const href = /^['"`]/.test(match[0]) ? undefined : this.plan.hrefs.get(match[0]);
      if (href == null) {
        continue;
      }
      if (match.index > position) {
        parts.push(text.slice(position, match.index));
      }
      parts.push([match[0], href]);
      position = match.index + match[0].length;
    }
    if (position < text.length) {
      parts.push(text.slice(position));
    }
    return parts;
  }

  description(doc: Doc | null, where: string): string {
    if (doc == null) {
      return '';
    }
    return [this.deprecation(doc, where), doc.summary, doc.body]
      .filter(each => each !== '')
      .map(each => this.text(each, where))
      .join('\n\n');
  }

  // What `@deprecated` says, ahead of the description.
  deprecation(doc: Doc | null, where: string): string {
    if (doc?.deprecated == null) {
      return '';
    }
    return this.text(`**Deprecated.** ${doc.deprecated}`.trim(), where);
  }

  props(props: Prop[], anchor: string, where: string): string {
    return this.dialect.props(
      props.map(prop => ({
        name: prop.name,
        type: this.typeParts(prop.type),
        required: !prop.optional,
        default: prop.default,
        description: this.description(prop.doc, `${where}.${prop.name}`),
      })),
      anchor,
    );
  }

  inherited(inherits: Inherited[], where: string): string {
    if (inherits.length === 0) {
      return '';
    }
    const links = inherits.map(({name, from}) => {
      const known = INHERITED[`${from}:${name}`];
      if (known == null) {
        this.errors.push(`${where}: pages.mts's INHERITED has no ${from}:${name}`);
        return `\`${name}\``;
      }
      return `[${known.label}](${known.url})`;
    });
    const list =
      links.length === 1 ? links[0] : `${links.slice(0, -1).join(', ')} and ${links.at(-1)}`;
    return `And ${list}.`;
  }

  examples(doc: Doc | null, where: string, heading: string | null): string[] {
    if (doc == null || doc.examples.length === 0) {
      return [];
    }
    const examples = doc.examples.map(example => this.text(example, where));
    return heading == null
      ? examples
      : [`${heading} ${doc.examples.length === 1 ? 'Example' : 'Examples'}`, ...examples];
  }

  signature(signature: Signature, where: string): string[] {
    const blocks = [this.dialect.signature(signature.code)];
    return blocks.concat(this.signatureDetails(signature, where));
  }

  // A class's constructors, each with its parameters, after its own
  // description. What it returns goes without saying.
  constructors(entry: Extract<Export, {kind: 'class'}>, where: string): string[] {
    const blocks: string[] = [];
    for (const signature of entry.constructors) {
      blocks.push(this.dialect.signature(signature.code));
    }
    if (entry.constructorDoc != null) {
      blocks.push(this.description(entry.constructorDoc, where));
    }
    for (const signature of entry.constructors) {
      blocks.push(...this.signatureDetails(signature, where, false));
    }
    return blocks;
  }

  // A signature's type parameters, parameters and return, as lists.
  signatureDetails(signature: Signature, where: string, returns = true): string[] {
    const blocks: string[] = [];
    const anchor = slug(where);
    if (signature.typeParameters.length > 0) {
      blocks.push(
        '**Type parameters**',
        this.props(signature.typeParameters, `${anchor}-type`, where),
      );
    }
    if (signature.parameters.length > 0) {
      blocks.push('**Parameters**', this.props(signature.parameters, `${anchor}-param`, where));
    }
    const {type, doc} = signature.returns;
    if (returns && (type !== 'void' || doc != null)) {
      blocks.push(`**Returns** \`${type}\`${doc != null ? `: ${this.text(doc, where)}` : ''}`);
    }
    return blocks;
  }

  member(member: Member, owner: string, level: string, isEntry: boolean): string[] {
    const where = `${owner}.${member.name}`;
    const heading = isEntry ? where : member.name;
    const blocks = [`${level} ${heading}`];
    if (member.kind === 'method') {
      for (const signature of member.signatures) {
        blocks.push(this.dialect.signature(signature.code));
      }
      blocks.push(this.description(member.doc, where));
      for (const signature of member.signatures) {
        blocks.push(...this.signatureDetails(signature, where));
      }
    } else {
      blocks.push(
        this.dialect.signature(
          `${member.static ? `${owner}.` : ''}${member.name}${member.optional ? '?' : ''}: ${member.type}`,
        ),
        this.description(member.doc, where),
      );
    }
    blocks.push(...this.examples(member.doc, where, null));
    return blocks;
  }

  // The members of a class or object, by what they are, under headings one
  // level below `level`.
  members(entry: Export & {kind: 'class' | 'object'}, level: string, isEntry: boolean): string[] {
    const blocks: string[] = [];
    const groups: [string, (member: Member) => boolean][] = [
      ['Static methods', member => member.static && member.kind === 'method'],
      ['Static properties', member => member.static && member.kind === 'property'],
      ['Properties', member => !member.static && member.kind === 'property'],
      ['Methods', member => !member.static && member.kind === 'method'],
    ];
    const memberLevel = `${level}#`;
    for (const [title, test] of groups) {
      const members = entry.members.filter(test);
      if (members.length === 0) {
        continue;
      }
      if (!isEntry) {
        blocks.push(`${level} ${title}`);
      }
      for (const member of members) {
        blocks.push(...this.member(member, entry.name, memberLevel, isEntry));
      }
    }
    return blocks;
  }

  // Whether the page already lists a type's fields: the members of the
  // object it's about, as `Router`'s are `router`'s, or the props of the
  // component it's about, as `StatusPageProps`'s are `StatusPage`'s, which
  // its comment says.
  fieldsOfMain(entry: Export & {kind: 'type'}): 'members' | 'props' | null {
    const main = this.subject;
    const names = (list: {name: string}[]) => list.map(each => each.name).join();
    if (main?.kind === 'object') {
      return entry.fields.length > 0 && names(entry.fields) === names(main.members)
        ? 'members'
        : null;
    }
    if (main?.kind === 'component') {
      return names(entry.fields) === names(main.props) &&
        names(entry.inherits) === names(main.inherits)
        ? 'props'
        : null;
    }
    return null;
  }

  // An export as an entry among others, under a heading at `level`.
  entry(entry: Export, level: string): string[] {
    const where = entry.name;
    const blocks = [`${level} ${entry.name}`, this.dialect.meta(entry.kind, null)];
    switch (entry.kind) {
      case 'external': {
        const library = EXTERNAL[entry.from];
        if (library == null) {
          this.errors.push(`${where}: pages.mts's EXTERNAL has no ${entry.from}`);
          blocks.push(`From \`${entry.from}\`.`);
        } else {
          blocks.push(`${library.label}'s: [its documentation](${library.url(entry.name)}).`);
        }
        return blocks;
      }
      case 'hook':
      case 'function':
        blocks.push(...entry.signatures.map(each => this.dialect.signature(each.code)));
        blocks.push(this.description(entry.doc, where));
        for (const signature of entry.signatures) {
          blocks.push(...this.signatureDetails(signature, where));
        }
        break;
      case 'type': {
        blocks.push(this.description(entry.doc, where));
        const fieldsOfMain = this.fieldsOfMain(entry);
        if (fieldsOfMain === 'members') {
          blocks.push(`Its fields are \`${this.subject!.name}\`'s, above.`);
        }
        if (fieldsOfMain != null) {
          break;
        }
        if (entry.declaration != null) {
          blocks.push(this.dialect.signature(entry.declaration));
        }
        if (entry.fields.length > 0) {
          blocks.push(this.props(entry.fields, slug(entry.name), where));
        }
        blocks.push(this.inherited(entry.inherits, where));
        break;
      }
      case 'component':
        blocks.push(this.description(entry.doc, where));
        blocks.push(this.props(entry.props, slug(entry.name), where));
        blocks.push(this.inherited(entry.inherits, where));
        break;
      case 'class':
      case 'object':
        blocks.push(this.description(entry.doc, where));
        if (entry.kind === 'class') {
          blocks.push(...this.constructors(entry, `${where}.constructor`));
        }
        blocks.push(...this.members(entry, level, true));
        break;
    }
    blocks.push(...this.examples(entry.doc, where, null));
    return blocks;
  }

  // An export's own page.
  main(page: Page, main: Export): string[] {
    const where = main.name;
    const blocks = [this.dialect.meta(main.kind, page), this.deprecation(main.doc, where)];
    if (main.doc?.summary) {
      blocks.push(this.text(main.doc.summary, where));
    }
    if (page.screenshot != null) {
      blocks.push(this.dialect.window(page.screenshot));
    }
    const importKind = main.kind === 'type' ? 'import type' : 'import';
    blocks.push(`\`\`\`tsx\n${importKind} {${main.name}} from '${page.package.name}';\n\`\`\``);
    blocks.push(...this.examples(main.doc, where, '##'));
    switch (main.kind) {
      case 'component':
        blocks.push('## Props');
        blocks.push(
          main.props.length > 0 ? this.props(main.props, 'prop', where) : 'No props of its own.',
        );
        blocks.push(this.inherited(main.inherits, where));
        for (const component of main.statics) {
          blocks.push(`## ${component.name}`);
          if (component.kind === 'component') {
            blocks.push(this.description(component.doc, component.name));
            blocks.push(this.props(component.props, slug(component.name), component.name));
            blocks.push(this.inherited(component.inherits, component.name));
          }
        }
        break;
      case 'class':
        if (main.constructors.length > 0) {
          blocks.push('## Constructor', ...this.constructors(main, `${where}.constructor`));
        }
        blocks.push(...this.members(main, '##', false));
        break;
      case 'object':
        blocks.push(...this.members(main, '##', false));
        break;
      case 'hook':
      case 'function':
        // A function with others on its page, as a navigator's factory with
        // its options, leads with them, and gives its long signature last.
        if (page.entries.length === 0) {
          blocks.push(...this.functionSignature(main, where));
        }
        break;
      case 'type':
        blocks.push('## Declaration');
        if (main.declaration != null) {
          blocks.push(this.dialect.signature(main.declaration));
        }
        if (main.fields.length > 0) {
          blocks.push(this.props(main.fields, 'prop', where));
        }
        blocks.push(this.inherited(main.inherits, where));
        break;
    }
    if (main.doc?.body) {
      blocks.push('## More', this.text(main.doc.body, where));
    }
    for (const entry of page.entries) {
      blocks.push(...this.entry(entry, '##'));
    }
    if ((main.kind === 'function' || main.kind === 'hook') && page.entries.length > 0) {
      blocks.push(...this.functionSignature(main, where));
    }
    return blocks;
  }

  functionSignature(main: Export & {kind: 'hook' | 'function'}, where: string): string[] {
    const blocks = ['## Signature'];
    for (const signature of main.signatures) {
      blocks.push(...this.signature(signature, where));
    }
    return blocks;
  }

  overview(page: Page): string[] {
    const blocks = [this.dialect.header(page, this.dialect.prose(page.package.summary))];
    for (const [kind, title] of GROUPS) {
      const linked = page.linked.filter(each => each.kind === kind);
      const entries = page.entries.filter(each => each.kind === kind);
      if (linked.length === 0 && entries.length === 0) {
        continue;
      }
      blocks.push(`## ${title}`);
      if (linked.length > 0) {
        const configs = new Map(page.config.pages.map(each => [each.export, each] as const));
        const cards = linked.map(each => ({
          each,
          title: configs.get(each.name)?.title,
          sort: configs.get(each.name)?.title ?? each.name,
        }));
        blocks.push(
          this.dialect.cards(
            cards
              .sort((a, b) => a.sort.localeCompare(b.sort))
              .map(({each, title}) => ({
                name: each.name,
                title,
                href: this.plan.hrefs.get(each.name)!,
                summary: this.dialect.prose(plainText(each.doc?.summary ?? '')),
                screenshot: configs.get(each.name)?.screenshot,
              })),
          ),
        );
      }
      for (const entry of entries) {
        blocks.push(...this.entry(entry, '###'));
      }
    }
    if (page.config.gallery != null) {
      blocks.push(
        '## The icons',
        this.dialect.prose(
          "Each icon is a component, its name in PascalCase with `Icon` at the end: `edit-copy` is `EditCopyIcon`. The package's `icons.json` lists each icon's name, component, keywords and states.",
        ),
        this.dialect.gallery(page.config.gallery),
      );
    }
    return blocks;
  }

  page(page: Page): string {
    this.where = page.path;
    this.subject = page.main;
    const blocks = page.main == null ? this.overview(page) : this.main(page, page.main);
    return `${this.dialect.frontMatter(page)}${blocks.filter(each => each !== '').join('\n\n')}\n`;
  }
}

// Each page's text, by its path, and the errors writing them found: links
// to nothing, and libraries' types the config doesn't name.
export function renderPages(
  plan: Plan,
  dialect: Dialect,
): {pages: Map<string, string>; errors: string[]} {
  const errors: string[] = [];
  const renderer = new Renderer(plan, dialect, errors);
  const pages = new Map(plan.pages.map(page => [page.path, renderer.page(page)]));
  return {pages, errors};
}
