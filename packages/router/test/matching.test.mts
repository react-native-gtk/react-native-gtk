// How files become routes and hrefs find them: Expo Router's cases, where its
// behaviour is ours, in its getRoutes and navigation tests, and the router's own.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, it} from 'node:test';

import {createRequire} from 'node:module';

import {hrefOfUrl, isExternalHref, matchHref, parseHref, pathOfRoute} from '../src/href.ts';
import {type RouteContext, type RouteNode, routeTree} from '../src/routes.ts';

const {defaultRoutesDirectory, generateRouteTypes, routeTypes} = createRequire(import.meta.url)(
  '../cli/routeTypes.js',
);

const Component = () => null;

function tree(files: string[], settings: Record<string, object> = {}): RouteNode {
  const modules = new Map(
    files.map(file => [`./${file}`, {default: Component, unstable_settings: settings[file]}]),
  );
  const context = ((id: string) => modules.get(id)) as unknown as RouteContext;
  context.keys = () => [...modules.keys()];
  return routeTree(context, {layout: Component, notFound: Component});
}

// Where an href leads: the routes' names, then its params.
function match(
  files: string[],
  href: Parameters<typeof parseHref>[0],
  {focused = [] as string[], base = [] as string[]} = {},
) {
  const {path: hrefPath, query} = parseHref(href, base);
  const routes = matchHref(tree(files), hrefPath, query, focused);
  return {
    names: routes.map(route => route.name),
    params: routes.at(-1)?.params ?? {},
    path: routes.flatMap(route => pathOfRoute(route.name, route.params)),
  };
}

const names = (node: RouteNode): unknown[] =>
  (node.children ?? []).map(child =>
    child.children != null ? [child.name, names(child)] : child.name,
  );

describe('route tree', () => {
  it('names routes relative to the closest layout', () => {
    assert.deepEqual(names(tree(['_layout.tsx', 'a/b.tsx', 'c/_layout.tsx', 'c/d/e.tsx'])), [
      'a/b',
      ['c', ['d/e']],
      '+not-found',
    ]);
  });

  it('adds a +not-found only if the root has none', () => {
    assert.deepEqual(names(tree(['index.tsx'])), ['index', '+not-found']);
    assert.deepEqual(names(tree(['+not-found.tsx', 'index.tsx'])), ['index', '+not-found']);
  });

  it('allows an index one level above its subroutes', () => {
    assert.deepEqual(names(tree(['[a].tsx', '[a]/[b].tsx'])), ['[a]', '[a]/[b]', '+not-found']);
  });

  it('rejects a route that ends with a group', () => {
    assert.throws(() => tree(['folder/(b).tsx']), /can't end with a \(group\)/);
  });

  it('rejects two files of one route', () => {
    assert.throws(() => tree(['a.js', 'a.tsx']), /conflict on the route "\/a"/);
    assert.throws(
      () => tree(['test/folder/b.tsx', 'test/folder/b.js']),
      /conflict on the route "\/test\/folder\/b"/,
    );
    assert.throws(() => tree(['(a)/b.tsx', '(a,b)/b.tsx']), /conflict/);
  });

  it('allows one route in separate groups', () => {
    tree(['(a)/c.tsx', '(b)/c.tsx']);
    tree(['(a)/test/c.tsx', 'test/(a)/c.tsx']);
  });

  it('ignores files that are no routes', () => {
    assert.deepEqual(names(tree(['+html.tsx', 'types.d.ts', 'index.tsx'])), [
      'index',
      '+not-found',
    ]);
    // A directory named as +not-found is not one.
    assert.deepEqual(names(tree(['+not-found/index.tsx', 'index.tsx'])), ['index', '+not-found']);
  });

  it('expands shared groups', () => {
    assert.deepEqual(names(tree(['(a,b)/_layout.tsx', '(a,b)/page.tsx', '(b)/only.tsx'])), [
      ['(a)', ['page']],
      ['(b)', ['only', 'page']],
      '+not-found',
    ]);
    assert.deepEqual(names(tree(['(single)/directory/(a,b)/mixed.tsx'])), [
      '(single)/directory/(a)/mixed',
      '(single)/directory/(b)/mixed',
      '+not-found',
    ]);
  });

  it('takes this platform’s file, and leaves other platforms’', () => {
    const node = tree(['page.tsx', 'page.gtk.tsx', 'other.ios.tsx']);
    assert.deepEqual(names(node), ['page', '+not-found']);
    assert.deepEqual(names(tree(['page.gtk.tsx', 'page.tsx'])), ['page', '+not-found']);
    // No two of one platform, though.
    assert.throws(() => tree(['a.gtk.tsx', 'a.gtk.js']), /conflict/);
  });
});

describe('matching', () => {
  it('prefers static routes, then dynamic ones, then catch-alls', () => {
    const files = ['index.tsx', 'a.tsx', '[b].tsx', '[...c].tsx'];
    assert.deepEqual(match(files, '/').names, ['index']);
    assert.deepEqual(match(files, '/a').names, ['a']);
    assert.deepEqual(match(files, '/x').names, ['[b]']);
    assert.deepEqual(match(files, '/x/y').names, ['[...c]']);
  });

  it('prefers what is static earlier in the path', () => {
    const files = ['a/[b].tsx', '[c]/d.tsx'];
    assert.deepEqual(match(files, '/a/d').names, ['a/[b]']);
  });

  it('gives params from the path, and a catch-all an array', () => {
    assert.deepEqual(match(['notes/[id].tsx'], '/notes/1').params, {id: '1'});
    assert.deepEqual(match(['docs/[...path].tsx'], '/docs/a/b').params, {
      path: ['a', 'b'],
    });
  });

  it('needs a catch-all to have a segment', () => {
    assert.deepEqual(match(['docs/[...path].tsx'], '/docs').names, ['+not-found']);
  });

  it('has the nearest +not-found take what matches nothing', () => {
    const files = ['index.tsx', '+not-found.tsx', 'nested/+not-found.tsx'];
    const root = match(files, '/123/456?test=true');
    assert.deepEqual(root.names, ['+not-found']);
    assert.deepEqual(root.params, {test: 'true', 'not-found': ['123', '456']});
    assert.deepEqual(root.path, ['123', '456']);
    const nested = match(files, '/nested/123/456?test=true');
    assert.deepEqual(nested.names, ['nested/+not-found']);
    assert.deepEqual(nested.params, {test: 'true', 'not-found': ['123', '456']});
    assert.deepEqual(nested.path, ['nested', '123', '456']);
  });

  it('has routes win over +not-found', () => {
    assert.deepEqual(match(['[slug].tsx', '+not-found.tsx'], '/1').names, ['[slug]']);
    assert.deepEqual(match(['[...slug].tsx', '+not-found.tsx'], '/1').names, ['[...slug]']);
  });

  it('looks through groups, and takes an href that names them', () => {
    const files = [
      'example/(a,b)/_layout.tsx',
      'example/(a,b)/folder/(c,d)/_layout.tsx',
      'example/(a,b)/folder/(c,d)/index.tsx',
    ];
    assert.deepEqual(match(files, '/example/(a)/folder/(d)').names, [
      'example/(a)',
      'folder/(d)',
      'index',
    ]);
    assert.deepEqual(match(files, '/example/(a)/folder/(d)').path, ['example', 'folder']);
    assert.deepEqual(match(files, '/example/(b)/folder').names, [
      'example/(b)',
      'folder/(c)',
      'index',
    ]);
  });

  const SHARED = [
    '_layout.tsx',
    '(tabs)/_layout.tsx',
    '(tabs)/(home)/_layout.tsx',
    '(tabs)/(home)/index.tsx',
    '(tabs)/(home)/(nested)/shared.tsx',
    '(tabs)/(profile)/_layout.tsx',
    '(tabs)/(profile)/index.tsx',
    '(tabs)/(profile)/shared.tsx',
  ];

  it('stays in the group the app is in', () => {
    const focused = ['(tabs)', '(profile)', 'index'];
    assert.deepEqual(match(SHARED, '/shared', {focused}).names, ['(tabs)', '(profile)', 'shared']);
    assert.deepEqual(match(SHARED, '/shared', {focused: ['(tabs)', '(home)', 'index']}).names, [
      '(tabs)',
      '(home)',
      '(nested)/shared',
    ]);
  });

  it('follows an href that names a group, wherever the app is', () => {
    assert.deepEqual(
      match(SHARED, '/(home)/shared', {
        focused: ['(tabs)', '(profile)', 'index'],
      }).names,
      ['(tabs)', '(home)', '(nested)/shared'],
    );
  });

  it('shows the first screen of a layout without an index', () => {
    const files = ['settings/_layout.tsx', 'settings/general.tsx', 'other.tsx'];
    assert.deepEqual(match(files, '/settings').names, ['settings']);
    // The root's too: its navigator's first screen, rather than a +not-found.
    assert.deepEqual(match(['one.tsx', 'two.tsx'], '/').names, []);
    // Which an index or a +not-found alone doesn't change.
    assert.deepEqual(match(['index.tsx'], '/').names, ['index']);
    assert.deepEqual(match(['+not-found.tsx'], '/').names, ['+not-found']);
  });

  it('warns of a param in the path and the query, and takes the path’s', () => {
    const warn = console.warn;
    const warnings: string[] = [];
    console.warn = message => warnings.push(message);
    try {
      assert.deepEqual(match(['[id].tsx'], '/test?id=other').params, {id: 'test'});
    } finally {
      console.warn = warn;
    }
    assert.match(warnings[0], /gives the param "id"/);
  });

  it('gives a layout’s anchor', () => {
    const node = tree(['(group)/_layout.tsx', '(group)/apple.tsx', '(group)/orange.tsx'], {
      '(group)/_layout.tsx': {anchor: 'apple'},
    });
    assert.deepEqual(matchHref(node, ['orange'], {})[0].anchor, 'apple');
  });
});

describe('hrefs', () => {
  it('resolves relative hrefs against the page’s directory', () => {
    assert.deepEqual(parseHref('./bar', ['test']).path, ['test', 'bar']);
    assert.deepEqual(parseHref('../apple/one?orange=1', ['test']).path, ['apple', 'one']);
    assert.deepEqual(parseHref('./x', []).path, ['x']);
    assert.deepEqual(parseHref('../../x', ['a']).path, ['x']);
  });

  it('collapses slashes, so that a path is never another host’s', () => {
    assert.deepEqual(parseHref('//evil.example/x', ['a']).path, ['evil.example', 'x']);
  });

  it('decodes, and leaves what doesn’t decode', () => {
    assert.deepEqual(parseHref('/start%20end', []).path, ['start end']);
    const {query} = parseHref('/test?par%20am=start%20end&percent=start%end&a=b+c', []);
    assert.deepEqual(query, {
      'par am': 'start end',
      percent: 'start%end',
      a: 'b c',
    });
  });

  it('starts the query at the first ?, and a value at the first =', () => {
    assert.deepEqual(parseHref('/search?q=a=b&next=/x?y=1&flag', []), {
      path: ['search'],
      query: {q: 'a=b', next: '/x?y=1', flag: ''},
    });
    assert.deepEqual(parseHref('/a?b#c?d=e#f', []), {path: ['a'], query: {b: ''}});
  });

  it('reads + as a space in names too', () => {
    assert.deepEqual(parseHref('/a?first+name=Ada+Lovelace', []).query, {
      'first name': 'Ada Lovelace',
    });
  });

  it('collects a repeated query, and ignores a hash', () => {
    assert.deepEqual(parseHref('/a?tag=x&tag=y#top', []), {
      path: ['a'],
      query: {tag: ['x', 'y']},
    });
    assert.deepEqual(parseHref('/a#top', []).path, ['a']);
  });

  it('fills an object’s pathname, and leaves the rest as its query', () => {
    assert.deepEqual(
      parseHref({pathname: '/[some]/cool/[thing]', params: {some: 'a', thing: 2, x: 'y'}}, []),
      {path: ['a', 'cool', '2'], query: {x: 'y'}},
    );
    assert.deepEqual(
      parseHref({pathname: '/docs/[...path]', params: {path: ['a', 'b']}}, []).path,
      ['docs', 'a', 'b'],
    );
  });

  it('keeps params as they are, which need no encoding in an object', () => {
    assert.deepEqual(
      parseHref(
        {pathname: '/abc', params: {two: 'https://localhost:8081/?foo=bar', three: ['one', 'two']}},
        [],
      ).query,
      {two: 'https://localhost:8081/?foo=bar', three: ['one', 'two']},
    );
  });

  it('drops params without a value', () => {
    assert.deepEqual(
      parseHref({pathname: '/alpha', params: {beta: null, gamma: undefined, three: 1}}, []).query,
      {three: '1'},
    );
  });

  it('knows what leaves the app', () => {
    for (const href of ['https://a.example', 'mailto:a@b.example', 'tel:123', 'myapp://x']) {
      assert.ok(isExternalHref(href), href);
    }
    assert.ok(isExternalHref({pathname: 'https://a.example'}));
    for (const href of ['/a', './a:b', '/a:b', '/https://a']) {
      assert.ok(!isExternalHref(href), href);
    }
  });
});

describe('URLs the app is opened with', () => {
  it("lead to the page of their path with one of the app's schemes", () => {
    const schemes = ['myapp'];
    assert.equal(hrefOfUrl('myapp://notes/1?sort=new', schemes), '/notes/1?sort=new');
    assert.equal(hrefOfUrl('myapp:notes/1', schemes), '/notes/1');
    assert.equal(hrefOfUrl('MyApp:///notes', schemes), '/notes');
    assert.equal(hrefOfUrl('myapp://', schemes), '/');
  });

  it('lead nowhere with another scheme', () => {
    assert.equal(hrefOfUrl('file:///notes.txt', ['myapp']), null);
    assert.equal(hrefOfUrl('myapps://notes', ['myapp']), null);
    assert.equal(hrefOfUrl('notes/1', ['myapp']), null);
  });
});

describe('routes directory', () => {
  // An app's root with these files, for the test to look at.
  function withApp(files: string[], test: (root: string) => void) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
    try {
      for (const file of files) {
        const target = path.join(root, file);
        fs.mkdirSync(path.dirname(target), {recursive: true});
        fs.writeFileSync(target, '');
      }
      test(root);
    } finally {
      fs.rmSync(root, {recursive: true});
    }
  }

  it('is app, without src/app, as in Expo Router', () => {
    withApp(['app/index.tsx', 'src/index.ts'], root => {
      assert.equal(defaultRoutesDirectory(root), 'app');
    });
  });

  it('is src/app when there is one, before app', () => {
    withApp(['src/app/index.tsx', 'app/other.tsx'], root => {
      assert.equal(defaultRoutesDirectory(root), path.join('src', 'app'));
    });
  });

  it('is app when src/app is a file', () => {
    withApp(['src/app', 'app/index.tsx'], root => {
      assert.equal(defaultRoutesDirectory(root), 'app');
    });
  });

  it('gives the types from src/app by default', () => {
    withApp(['src/app/notes.tsx', 'app/other.tsx'], root => {
      generateRouteTypes(root);
      const text = fs.readFileSync(path.join(root, '.react-native-gtk/routes.d.ts'), 'utf8');
      assert.match(text, /"\/notes"/);
      assert.doesNotMatch(text, /"\/other"/);
    });
  });
});

describe('generated types', () => {
  function generated(files: string[]) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'routes-'));
    try {
      for (const file of files) {
        const target = path.join(directory, file);
        fs.mkdirSync(path.dirname(target), {recursive: true});
        fs.writeFileSync(target, '');
      }
      return routeTypes(directory) as string;
    } finally {
      fs.rmSync(directory, {recursive: true});
    }
  }

  it('lists a route once, with each group that leads to it', () => {
    const text = generated(['(a,b)/page.tsx', 'index.tsx']);
    assert.match(
      text,
      /"\/page": \{params: \{\}; href: `\/page` \| `\/\(a\)\/page` \| `\/\(b\)\/page`\}/,
    );
  });

  it('agrees with the tree on files, platforms and layouts', () => {
    const text = generated([
      '_layout.tsx',
      'a.gtk.tsx',
      'b.ios.tsx',
      '+not-found.tsx',
      '+other/page.tsx',
      'settings/_layout.tsx',
      'settings/general.tsx',
      'types.d.ts',
    ]);
    assert.match(text, /"\/a"/);
    assert.doesNotMatch(text, /\/b|\+|types|_layout/);
    assert.match(text, /"\/settings"/);
    assert.match(text, /"\/settings\/general"/);
  });

  // Each route the types give leads to a page, as the router matches it.
  function routeNames(files: string[]) {
    const names = [...generated(files).matchAll(/^ {6}"(\/[^"]*)":/gm)].map(match => match[1]);
    for (const name of names) {
      const path = name.split('/').filter(Boolean);
      assert.notEqual(
        matchHref(tree(files), path, {}).at(-1)?.name.split('/').at(-1),
        '+not-found',
        `${name} leads nowhere`,
      );
    }
    return names.sort();
  }

  it('gives the root an href without an index, which shows its first screen', () => {
    assert.deepEqual(routeNames(['a.tsx', 'b.tsx']), ['/', '/a', '/b']);
    assert.deepEqual(routeNames(['_layout.tsx', '(tabs)/_layout.tsx', '(tabs)/a.tsx']), [
      '/',
      '/a',
    ]);
  });

  it('gives no href to a layout with no page', () => {
    assert.deepEqual(routeNames(['index.tsx', 'empty/_layout.tsx', 'empty/+not-found.tsx']), ['/']);
    assert.deepEqual(routeNames(['index.tsx', 'notes/_layout.tsx', 'notes/[id].tsx']), [
      '/',
      '/notes',
      '/notes/[id]',
    ]);
  });

  it('fails on the files the router fails on', () => {
    assert.throws(() => generated(['a.tsx', 'a.js']), /conflict on the route "\/a"/);
    assert.throws(() => generated(['folder/(b).tsx']), /can't end with a \(group\)/);
  });
});
