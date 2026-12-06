/**
 * The API reference's pages, from the extracted packages and the page config:
 * which exports each page documents, and where each export is, for links. The
 * website's and the shipped docs' renderers share it, so a link such as
 * `/api/router/#uselocalsearchparams` reaches the same entry in both.
 */

import type {Export, Package} from './extract.mts';
import {PACKAGES, type PackageConfig, type Screenshot} from './pages.mts';

export type Page = {
  // Its path in the docs, such as `api/router` for a package's overview or
  // `api/router/link` for an export's.
  path: string;
  title: string;
  description: string;
  package: Package;
  config: PackageConfig;
  // The export the page is about, or null for the overview.
  main: Export | null;
  // What else it documents, in order: an overview's exports that have no
  // page of their own, or what the config puts with the main export.
  entries: Export[];
  // An overview's exports that have pages of their own.
  linked: Export[];
  screenshot?: Screenshot;
  order: number;
};

export type Plan = {
  pages: Page[];
  // Where each export, and each member of one, is documented, as a website
  // path: `Link`, `router.navigate`, `Stack.Screen`.
  hrefs: Map<string, string>;
  errors: string[];
};

// A heading's anchor, as the website's slugger makes it.
export function slug(heading: string): string {
  return heading
    .replace(/`/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

// An export's page's name: `RouterRoot` is `router-root`.
export function pageName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

// Plain text of a summary, for a page's description: its links' text, and
// its code without backticks.
export function plainText(markdown: string): string {
  return markdown
    .replace(/\{@link\s+([^}\s]+)\s*\}/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1');
}

// The pages of the packages, as the config places their exports.
export function planPages(packages: Package[]): Plan {
  const pages: Page[] = [];
  const hrefs = new Map<string, string>();
  const errors: string[] = [];
  for (const config of PACKAGES) {
    const pkg = packages.find(each => each.name === config.package);
    if (pkg == null) {
      errors.push(`${config.package} isn't extracted`);
      continue;
    }
    const byName = new Map(pkg.exports.map(each => [each.name, each]));
    const find = (name: string) => {
      const found = byName.get(name);
      if (found == null) {
        errors.push(`${config.package} has no export ${name}, which the config names`);
      }
      return found;
    };
    const base = `api/${config.slug}`;
    // What has a page of its own: each component, and what the config gives
    // one.
    const own = new Map<
      string,
      {screenshot?: Screenshot; with: string[]; title?: string; slug?: string}
    >();
    for (const each of pkg.exports) {
      if (each.kind === 'component') {
        own.set(each.name, {with: []});
      }
    }
    for (const page of config.pages) {
      if (find(page.export) != null) {
        own.set(page.export, {
          screenshot: page.screenshot,
          with: page.with ?? [],
          title: page.title,
          slug: page.slug,
        });
      }
      for (const name of page.with ?? []) {
        find(name);
      }
    }
    // A component's props type goes with it, as `LinkProps` with `Link`.
    for (const each of pkg.exports) {
      const component = each.name.replace(/Props$/, '');
      if (
        each.kind === 'type' &&
        component !== each.name &&
        byName.get(component)?.kind === 'component'
      ) {
        const page = own.get(component)!;
        if (!page.with.includes(each.name)) {
          page.with.push(each.name);
        }
      }
    }
    const placed = new Set([...own.values()].flatMap(page => page.with));
    const overviewEntries = pkg.exports.filter(
      each => !own.has(each.name) && !placed.has(each.name),
    );
    const linked = pkg.exports.filter(each => own.has(each.name) && !placed.has(each.name));
    pages.push({
      path: base,
      title: config.title,
      description: plainText(pkg.summary),
      package: pkg,
      config,
      main: null,
      entries: overviewEntries,
      linked,
      order: 0,
    });
    for (const entry of overviewEntries) {
      addHrefs(hrefs, entry, `/${base}/`, true);
    }
    let order = 1;
    const titled = [...own].map(
      ([name, page]) => [name, {...page, title: page.title ?? name}] as const,
    );
    for (const [name, page] of titled.sort(([, a], [, b]) => a.title.localeCompare(b.title))) {
      if (placed.has(name)) {
        continue;
      }
      const main = byName.get(name)!;
      const path = `${base}/${page.slug ?? pageName(name)}`;
      const entries = page.with.map(each => byName.get(each)).filter(each => each != null);
      pages.push({
        path,
        title: page.title,
        description: plainText(main.doc?.summary ?? ''),
        package: pkg,
        config,
        main,
        entries,
        linked: [],
        screenshot: page.screenshot,
        order: order++,
      });
      addHrefs(hrefs, main, `/${path}/`, false);
      for (const entry of entries) {
        addHrefs(hrefs, entry, `/${path}/`, true);
      }
    }
  }
  return {pages, hrefs, errors};
}

// Where an export and its members are on the page at `href`: at its heading,
// for an entry among others, or the page itself.
function addHrefs(hrefs: Map<string, string>, entry: Export, href: string, isEntry: boolean) {
  hrefs.set(entry.name, isEntry ? `${href}#${slug(entry.name)}` : href);
  if (entry.kind === 'class' || entry.kind === 'object') {
    for (const member of entry.members) {
      const name = `${entry.name}.${member.name}`;
      hrefs.set(name, `${href}#${slug(isEntry ? name : member.name)}`);
    }
  }
  if (entry.kind === 'component') {
    for (const component of entry.statics) {
      hrefs.set(component.name, `${href}#${slug(component.name)}`);
    }
  }
}
