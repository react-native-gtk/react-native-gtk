// What the CLI makes of an app's files, without building it: its project's
// configuration, and its Flatpak manifest.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, describe, it} from 'node:test';

import {appName, dependencyConfig, flatpakProject, projectConfig} from '../cli/config.js';
import {classifyAppLine} from '../cli/devScreen.js';
import {developmentManifest, flatpakManifest} from '../cli/flatpak/manifest.js';
import {refreshAgentsSection, writeAgentsSection} from '../cli/agentsSection.js';
import initGtk from '../cli/init.js';

const HOST_PACKAGE = `node_modules/@react-native-gtk/host-${process.platform}-${process.arch}`;

function tarball(name: string, extra: object = {}) {
  return {
    resolved: `https://registry.npmjs.org/${name}/-/${name}.tgz`,
    integrity: `sha512-${Buffer.from(name).toString('base64')}`,
    ...extra,
  };
}

const PACKAGES = {
  '': {name: 'app'},
  'node_modules/react-native': tarball('react-native', {
    dependencies: {'rn-dependency': '1'},
  }),
  'node_modules/@react-native-gtk/gtk': tarball('gtk'),
  'node_modules/rn-dependency': tarball('rn-dependency', {
    bin: {tool: './bin/tool.js'},
  }),
  'node_modules/app-dependency': tarball('app-dependency'),
};

const appsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rngtk-cli-test-'));
after(() => fs.rmSync(appsDir, {recursive: true}));

function appWith(files: Record<string, unknown>) {
  const root = fs.mkdtempSync(path.join(appsDir, 'app-'));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true});
    fs.writeFileSync(
      path.join(root, file),
      typeof content === 'string' ? content : JSON.stringify(content),
    );
  }
  return root;
}

const PROJECT = {
  name: 'MyApp',
  applicationId: 'org.example.MyApp',
  flatpak: {},
};

type FlatpakProject = Parameters<typeof flatpakManifest>[1];

function manifestOf(packages: object, project: FlatpakProject = PROJECT) {
  return flatpakManifest(appWith({'package-lock.json': {packages}}), project);
}

const moduleNamed = (manifest: any, name: string) =>
  manifest.modules.find((module: any) => module.name === name);

const unpacked = (module: any) =>
  module.sources
    .filter((source: any) => source.type === 'file')
    .map((source: any) => source['dest-filename']);

describe('flatpakManifest', () => {
  it('builds the app last, from what changes least to what changes most', () => {
    assert.deepEqual(
      manifestOf(PACKAGES).modules.map((module: any) => module.name),
      ['react-native-packages', 'react-native-gtk-host', 'app-packages', 'MyApp'],
    );
  });

  it("puts what the host's build needs apart from the app's packages", () => {
    const manifest = manifestOf(PACKAGES);
    assert.deepEqual(unpacked(moduleNamed(manifest, 'react-native-packages')), [
      'node_modules+@react-native-gtk+gtk.tgz',
      'node_modules+react-native.tgz',
      'node_modules+rn-dependency.tgz',
    ]);
    assert.deepEqual(unpacked(moduleNamed(manifest, 'app-packages')), [
      'node_modules+app-dependency.tgz',
    ]);
  });

  it('verifies each package with its hash from the lockfile', () => {
    const [source] = moduleNamed(manifestOf(PACKAGES), 'app-packages').sources;
    assert.equal(source.url, 'https://registry.npmjs.org/app-dependency/-/app-dependency.tgz');
    assert.equal(source.sha512, Buffer.from('app-dependency').toString('hex'));
  });

  it("links a package's executables, as npm does", () => {
    const script = moduleNamed(manifestOf(PACKAGES), 'react-native-packages').sources.at(-1);
    assert.ok(
      script.commands.includes(
        "ln -sf '../rn-dependency/bin/tool.js' '/app/react-native-gtk-build/node_modules/.bin/tool'",
      ),
    );
  });

  it('compiles the host, and builds against it, without a prebuilt one', () => {
    const manifest = manifestOf(PACKAGES);
    assert.ok(moduleNamed(manifest, 'react-native-gtk-host'));
    assert.match(
      moduleNamed(manifest, 'MyApp')['build-commands'].join('\n'),
      /-DRNGTK_PREBUILT_DIR=\/app\/react-native-gtk-build\/host/,
    );
  });

  it('builds against the prebuilt host, without compiling one', () => {
    const manifest = manifestOf({...PACKAGES, [HOST_PACKAGE]: tarball('host')});
    assert.equal(moduleNamed(manifest, 'react-native-gtk-host'), undefined);
    assert.ok(
      moduleNamed(manifest, 'MyApp')['build-commands'].some((command: string) =>
        command.includes(`-DRNGTK_PREBUILT_DIR=/app/react-native-gtk-build/${HOST_PACKAGE}`),
      ),
    );
    assert.ok(
      unpacked(moduleNamed(manifest, 'react-native-packages')).includes(
        `${HOST_PACKAGE.replaceAll('/', '+')}.tgz`,
      ),
    );
  });

  it("leaves out what doesn't install on this system", () => {
    const other = process.platform === 'linux' ? 'darwin' : 'linux';
    const manifest = manifestOf({
      ...PACKAGES,
      'node_modules/elsewhere': tarball('elsewhere', {os: [other]}),
      'node_modules/not-here': tarball('not-here', {os: [`!${process.platform}`]}),
      'node_modules/here': tarball('here', {os: [process.platform]}),
    });
    assert.deepEqual(unpacked(moduleNamed(manifest, 'app-packages')), [
      'node_modules+app-dependency.tgz',
      'node_modules+here.tgz',
    ]);
  });

  it('finds a dependency where Node would, nested before hoisted', () => {
    const manifest = manifestOf({
      ...PACKAGES,
      'node_modules/react-native': tarball('react-native', {dependencies: {nested: '1'}}),
      'node_modules/react-native/node_modules/nested': tarball('nested'),
      'node_modules/nested': tarball('other-nested'),
    });
    const host = unpacked(moduleNamed(manifest, 'react-native-packages'));
    assert.ok(host.includes('node_modules+react-native+node_modules+nested.tgz'));
    assert.ok(unpacked(moduleNamed(manifest, 'app-packages')).includes('node_modules+nested.tgz'));
  });

  it('adds what the app asks for to what any app needs, once', () => {
    const manifest = manifestOf(PACKAGES, {
      ...PROJECT,
      flatpak: {finishArgs: ['--share=network', '--socket=wayland']},
    });
    const args = manifest['finish-args'];
    assert.ok(args.includes('--share=network'));
    assert.equal(args.filter((arg: string) => arg === '--socket=wayland').length, 1);
  });

  for (const [title, packages, message] of [
    [
      'a package linked from outside the app',
      {...PACKAGES, 'node_modules/linked': {link: true, resolved: '../linked'}},
      /links \.\.\/linked, which isn't in the app's folder/,
    ],
    [
      'a package not from a tarball',
      {...PACKAGES, 'node_modules/untracked': {version: '1.0.0'}},
      /isn't installed from a tarball/,
    ],
    [
      'a package without a hash',
      {...PACKAGES, 'node_modules/unverified': {resolved: 'https://example.org/a.tgz'}},
      /no sha512 integrity/,
    ],
    [
      'a lockfile without the platform',
      {'': {}, 'node_modules/react-native': tarball('react-native')},
      /doesn't list node_modules\/@react-native-gtk\/gtk/,
    ],
  ] as const) {
    it(`says what's wrong with ${title}`, () => {
      assert.throws(() => manifestOf(packages), message);
    });
  }

  const LIBRARY = {name: 'library', buildsystem: 'cmake-ninja', sources: []};
  const withFlatpak = (flatpak: object) => ({platforms: {gtk: {flatpak}}});
  const ofPackages = (dependencies: object) =>
    flatpakManifest(appWith({'package-lock.json': {packages: PACKAGES}}), PROJECT, dependencies);

  it('builds what native packages need first, in a stable order', () => {
    const other = {...LIBRARY, name: 'another'};
    const names = (dependencies: object) =>
      ofPackages(dependencies)
        .modules.map((module: any) => module.name)
        .slice(0, 3);
    const expected = ['library', 'another', 'react-native-packages'];
    assert.deepEqual(
      names({
        b: withFlatpak({modules: [other], finishArgs: []}),
        a: withFlatpak({modules: [LIBRARY], finishArgs: []}),
      }),
      expected,
    );
    assert.deepEqual(
      names({
        a: withFlatpak({modules: [LIBRARY], finishArgs: []}),
        b: withFlatpak({modules: [other], finishArgs: []}),
      }),
      expected,
    );
  });

  it('builds a module packages share once, and what they ask for', () => {
    const manifest = ofPackages({
      a: withFlatpak({modules: [LIBRARY], finishArgs: ['--socket=pulseaudio']}),
      b: withFlatpak({modules: [LIBRARY], finishArgs: ['--socket=pulseaudio']}),
    });
    assert.equal(manifest.modules.filter((module: any) => module.name === 'library').length, 1);
    assert.equal(
      manifest['finish-args'].filter((arg: string) => arg === '--socket=pulseaudio').length,
      1,
    );
  });

  it('rejects modules that conflict', () => {
    assert.throws(
      () =>
        ofPackages({
          a: withFlatpak({modules: [LIBRARY], finishArgs: []}),
          b: withFlatpak({modules: [{...LIBRARY, buildsystem: 'meson'}], finishArgs: []}),
        }),
      /a and b define the Flatpak module library differently/,
    );
    assert.throws(
      () => ofPackages({a: withFlatpak({modules: [{...LIBRARY, name: 'MyApp'}], finishArgs: []})}),
      /a name the app's build uses/,
    );
  });

  it("links the app's own packages, from its folder, with what they need", () => {
    const manifest = manifestOf({
      ...PACKAGES,
      'node_modules/local': {resolved: 'packages/local', link: true},
      'node_modules/@me/scoped': {resolved: 'packages/scoped', link: true},
      'packages/local': {name: 'local', version: '1.0.0', dependencies: {needed: '1'}},
      'packages/scoped': {name: '@me/scoped', version: '1.0.0'},
      'packages/local/node_modules/needed': tarball('needed'),
    });
    const app = moduleNamed(manifest, 'MyApp');
    assert.deepEqual(app.sources[0].skip.slice(3), [
      'packages/scoped/node_modules',
      'packages/local/node_modules',
    ]);
    const commands = app['build-commands'].join('\n');
    assert.ok(
      commands.includes(
        `ln -sfn '../packages/local' '/app/react-native-gtk-build/node_modules/local'`,
      ),
    );
    assert.ok(
      commands.includes(
        `ln -sfn '../../packages/scoped' '/app/react-native-gtk-build/node_modules/@me/scoped'`,
      ),
    );
    assert.ok(
      unpacked(moduleNamed(manifest, 'app-packages')).includes(
        'packages+local+node_modules+needed.tgz',
      ),
    );
  });

  it('asks for a lockfile', () => {
    assert.throws(() => flatpakManifest(appWith({}), PROJECT), /npm install/);
  });
});

describe('runBuilder', () => {
  // Flatpak that runs until it's stopped, and says so, as a long build.
  const FAKE_FLATPAK = `#!/bin/sh
trap 'kill $child; echo "$1" > "$MARK.stopped"; exit 130' INT
touch "$MARK.started"
sleep 60 &
child=$!
wait $child
`;
  const BUILD = path.join(import.meta.dirname, '../cli/flatpak/build.js');
  const PROJECT_ID = {applicationId: 'org.example.Locked'};
  const until = async (test: () => boolean) => {
    for (let attempt = 0; attempt < 100 && !test(); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(test());
  };

  async function startBuild() {
    const root = appWith({'bin/flatpak': FAKE_FLATPAK});
    fs.chmodSync(path.join(root, 'bin/flatpak'), 0o755);
    const mark = path.join(root, 'mark');
    const env = {
      ...process.env,
      PATH: `${path.join(root, 'bin')}:${process.env.PATH}`,
      XDG_CACHE_HOME: path.join(root, 'cache'),
      MARK: mark,
    };
    const script = `require(${JSON.stringify(BUILD)})
      .runBuilder(['flatpak'], ${JSON.stringify(PROJECT_ID)}, [], process.cwd())
      .catch(error => { console.log(error.message); process.exit(1); });`;
    const start = () => spawn(process.execPath, ['-e', script], {cwd: root, env, stdio: 'pipe'});
    const build = start();
    await until(() => fs.existsSync(`${mark}.started`));
    return {build, start, mark};
  }

  const finished = (child: ReturnType<typeof spawn>) =>
    new Promise<{code: number | null; output: string}>(resolve => {
      let output = '';
      child.stdout?.on('data', data => (output += data));
      child.once('close', code => resolve({code, output}));
    });

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    it(`stops the build with SIGINT on ${signal}`, async () => {
      const {build, mark} = await startBuild();
      const done = finished(build);
      build.kill(signal);
      assert.equal((await done).code, 130);
      assert.equal(fs.readFileSync(`${mark}.stopped`, 'utf8').trim(), 'run');
    });
  }

  it('refuses a second build, until the first has stopped', async () => {
    const {build, start, mark} = await startBuild();
    const second = await finished(start());
    assert.equal(second.code, 1);
    assert.match(second.output, /Another build of this app is running/);
    assert.ok(!fs.existsSync(`${mark}.stopped`));

    const done = finished(build);
    build.kill('SIGTERM');
    await done;
    fs.rmSync(`${mark}.started`);
    const third = start();
    const thirdDone = finished(third);
    await until(() => fs.existsSync(`${mark}.started`));
    third.kill('SIGTERM');
    assert.equal((await thirdDone).code, 130);
  });
});

describe('developmentManifest', () => {
  it("has what packages need, up to the app's module", () => {
    const manifest = developmentManifest(PROJECT, 'org.example.MyApp.Devel', {
      a: {platforms: {gtk: {flatpak: {modules: [{name: 'library'}], finishArgs: []}}}},
    });
    assert.equal(manifest.id, 'org.example.MyApp.Devel');
    assert.deepEqual(
      manifest.modules.map((module: any) => module.name),
      ['library', 'MyApp'],
    );
  });

  it("has only the app's module without any", () => {
    assert.deepEqual(
      developmentManifest(PROJECT, 'id', {other: {platforms: {}}}).modules.map(
        (module: any) => module.name,
      ),
      ['MyApp'],
    );
  });
});

describe('dependencyConfig', () => {
  const NATIVE = {cmakeTarget: 't', packageHeader: 'h', packageFactory: 'f'};
  const flatpakOf = (flatpak: object) => {
    const config = dependencyConfig(appWith({'package.json': {name: 'p'}}), {...NATIVE, flatpak});
    assert.ok(config);
    return config.flatpak;
  };

  it('finds local sources from the package', () => {
    const root = appWith({'package.json': {name: 'p'}});
    const config = dependencyConfig(root, {
      ...NATIVE,
      flatpak: {modules: [{name: 'm', sources: [{type: 'patch', path: 'fix.patch'}]}]},
    });
    assert.ok(config);
    assert.equal(config.flatpak.modules[0].sources[0].path, path.join(root, 'fix.patch'));
  });

  it('accepts pinned sources', () => {
    const sources = [
      {type: 'git', url: 'https://example.org/a.git', commit: 'abc'},
      {type: 'archive', url: 'https://example.org/a.tgz', sha256: 'abc'},
    ];
    assert.deepEqual(flatpakOf({modules: [{name: 'm', sources}]}).modules[0].sources, sources);
  });

  for (const [title, flatpak, message] of [
    [
      'a git source without a commit',
      {modules: [{name: 'm', sources: [{type: 'git', url: 'u', tag: 'v1'}]}]},
      /must be pinned, with a commit/,
    ],
    [
      'an archive without a hash',
      {modules: [{name: 'm', sources: [{type: 'archive', url: 'u'}]}]},
      /must be pinned, with a sha256 or sha512/,
    ],
    ['a nested module', {modules: [{name: 'm', modules: [{name: 'n'}]}]}, /modules next to it/],
  ] as const) {
    it(`rejects ${title}`, () => {
      assert.throws(() => flatpakOf(flatpak), message);
    });
  }
});

describe('projectConfig', () => {
  const APP = {'gtk/CMakeLists.txt': '', 'package.json': {name: 'from-package'}};

  it('finds no project without gtk/', () => {
    assert.equal(projectConfig(appWith({'package.json': {}})), null);
  });

  it("reads the app's name from app.json, then package.json", () => {
    assert.equal(appName(appWith({...APP, 'app.json': {name: 'FromAppJson'}})), 'FromAppJson');
    const config = projectConfig(appWith(APP));
    assert.ok(config);
    assert.equal(config.name, 'from-package');
  });

  it("starts the app from package.json's main, or index.js", () => {
    const entry = (files: Record<string, unknown>, main?: string) =>
      projectConfig(
        appWith({...APP, ...files, 'package.json': {name: 'app', ...(main != null && {main})}}),
      )?.entry;
    assert.equal(entry({}), 'index.js');
    assert.equal(entry({'src/main.js': ''}, 'src/main.js'), 'src/main.js');
    assert.equal(entry({'src/main.js': ''}, './src/main'), 'src/main.js');
    assert.equal(
      entry(
        {'node_modules/router/package.json': {name: 'router'}, 'node_modules/router/entry.js': ''},
        'router/entry',
      ),
      'node_modules/router/entry.js',
    );
    assert.throws(() => entry({}, 'missing.js'), /its main, missing\.js, is no file/);
  });

  it('reads the schemes and MIME types the app opens', () => {
    const config = projectConfig(
      appWith({
        ...APP,
        'app.json': {name: 'A', gtk: {schemes: ['myapp'], mimeTypes: ['text/markdown']}},
      }),
    );
    assert.deepEqual(config?.schemes, ['myapp']);
    assert.deepEqual(config?.mimeTypes, ['text/markdown']);
    assert.deepEqual(projectConfig(appWith(APP))?.schemes, []);
  });

  it('reads the component "New Window" opens', () => {
    const newWindow = (gtk?: object) =>
      projectConfig(appWith({...APP, 'app.json': {name: 'A', gtk}}))?.newWindow;
    assert.equal(newWindow(), null);
    assert.equal(newWindow({newWindow: true}), true);
    assert.equal(newWindow({newWindow: 'Document'}), 'Document');
  });

  for (const [title, gtk, message] of [
    ['an application ID', {applicationId: 'nodots'}, /no application ID/],
    ['a scheme', {schemes: ['MyApp://']}, /gtk\.schemes has "MyApp:\/\/", which isn't a scheme/],
    ['schemes', {schemes: 'myapp'}, /gtk\.schemes is no list/],
    ['a MIME type', {mimeTypes: ['markdown']}, /which isn't a MIME type/],
    ['a window size', {window: {width: -1}}, /not a number of pixels/],
    ['a window setting', {window: {depth: 1}}, /gtk\.window has depth/],
    ['a new window', {newWindow: false}, /gtk\.newWindow is false/],
    ['a Flatpak setting', {flatpak: {modules: []}}, /gtk\.flatpak has modules/],
    ['permissions', {flatpak: {finishArgs: 'all'}}, /no list of strings/],
  ] as const) {
    it(`rejects ${title} it can't use`, () => {
      assert.throws(() => projectConfig(appWith({...APP, 'app.json': {name: 'A', gtk}})), message);
    });
  }
});

describe('flatpakProject', () => {
  // The CLI's configuration with only `project`, which may be wrong on purpose.
  const configWith = (project: object) =>
    ({project}) as unknown as Parameters<typeof flatpakProject>[0];

  it('needs a project, with an application ID', () => {
    assert.throws(() => flatpakProject(configWith({})), /init-gtk/);
    assert.throws(() => flatpakProject(configWith({gtk: {}})), /application ID/);
    assert.equal(flatpakProject(configWith({gtk: PROJECT})), PROJECT);
  });
});

describe('the dev screen', () => {
  const glog = (level: string, message: string) =>
    `${level}1101 22:22:06.589468 2034927296 ReactHost.cpp:71] ${message}`;

  it('shows what JavaScript logs, at its level', () => {
    assert.deepEqual(classifyAppLine(glog('I', '[JavaScript]: hello')), {
      kind: 'log',
      text: 'hello',
    });
    assert.equal(classifyAppLine(glog('W', '[JavaScript]: careful')).kind, 'warn');
    assert.equal(classifyAppLine(glog('E', '[JavaScript]: broken')).kind, 'error');
  });

  it("shows the host's errors, and hides the rest of its log", () => {
    assert.equal(classifyAppLine(glog('E', 'Could not reload the app')).kind, 'error');
    assert.equal(classifyAppLine(glog('F', 'Check failed')).kind, 'error');
    assert.equal(classifyAppLine(glog('W', 'evaluateJavaScript()')).kind, null);
    assert.equal(classifyAppLine(glog('I', 'Connected')).kind, null);
  });

  it("shows GLib's criticals, and hides its warnings", () => {
    assert.deepEqual(
      classifyAppLine('(App:12): Gtk-CRITICAL **: 22:22:06.100: gtk_widget_show: failed'),
      {kind: 'error', text: 'gtk_widget_show: failed'},
    );
    assert.equal(
      classifyAppLine('(App:12): Gdk-WARNING **: 22:22:06.100: frame timings').kind,
      null,
    );
  });

  it("shows what the app's own code prints, not the drivers'", () => {
    assert.equal(classifyAppLine('MyPackage: started').kind, 'output');
    assert.equal(classifyAppLine('  second line of a log').kind, 'output');
    assert.equal(classifyAppLine('MESA: error: ZINK: failed').kind, null);
    assert.equal(classifyAppLine('').kind, null);
  });
});

describe('init-gtk', () => {
  it('names the gtk/ project after the app, with an application ID from its words', () => {
    const root = appWith({'package.json': {name: 'my-app'}, 'app.json': {name: 'my-app'}});
    initGtk.func([], {root} as unknown as Parameters<typeof initGtk.func>[1]);
    const project = path.join(root, 'gtk');
    assert.match(
      fs.readFileSync(path.join(project, 'CMakeLists.txt'), 'utf8'),
      /rngtk_add_app\(my-app main\.cpp\)/,
    );
    for (const file of fs.readdirSync(project)) {
      assert.doesNotMatch(fs.readFileSync(path.join(project, file), 'utf8'), /hello-world/, file);
    }
    const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    assert.equal(appJson.gtk.applicationId, 'org.example.MyApp');
    assert.match(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), /BEGIN:react-native-gtk/);
  });
});

describe("AGENTS.md's section", () => {
  const SECTION = fs.readFileSync(path.join(import.meta.dirname, '../template/AGENTS.md'), 'utf8');
  const OLD_SECTION = '<!-- BEGIN:react-native-gtk -->\nOld advice.\n<!-- END:react-native-gtk -->';
  const read = (root: string, file: string) => fs.readFileSync(path.join(root, file), 'utf8');

  it("writes an app's AGENTS.md, and CLAUDE.md, which imports it", () => {
    const root = appWith({});
    assert.deepEqual(writeAgentsSection(root), ['Wrote AGENTS.md', 'Wrote CLAUDE.md']);
    assert.equal(read(root, 'AGENTS.md'), SECTION);
    assert.equal(read(root, 'CLAUDE.md'), '@AGENTS.md\n');
  });

  it('replaces its section, and keeps what the app wrote around it', () => {
    const root = appWith({
      'AGENTS.md': `# Notes\n\nMine.\n\n${OLD_SECTION}\n\n## More of mine\n`,
      'CLAUDE.md': '@AGENTS.md\n',
    });
    assert.deepEqual(writeAgentsSection(root), ["Updated React Native GTK's section of AGENTS.md"]);
    assert.equal(
      read(root, 'AGENTS.md'),
      `# Notes\n\nMine.\n\n${SECTION.trimEnd()}\n\n## More of mine\n`,
    );
    assert.deepEqual(writeAgentsSection(root), []);
  });

  it("puts its section before an AGENTS.md's own, and imports it into CLAUDE.md", () => {
    const root = appWith({'AGENTS.md': '# Mine\n', 'CLAUDE.md': 'Be brief.\n'});
    writeAgentsSection(root);
    assert.equal(read(root, 'AGENTS.md'), `${SECTION}\n# Mine\n`);
    assert.equal(read(root, 'CLAUDE.md'), '@AGENTS.md\n\nBe brief.\n');
  });

  it('refreshes an old section as the app runs, and leaves what has none', () => {
    const old = appWith({'AGENTS.md': `# Notes\n\n${OLD_SECTION}\n`});
    assert.match(refreshAgentsSection(old) ?? '', /^Updated/);
    assert.equal(read(old, 'AGENTS.md'), `# Notes\n\n${SECTION}`);
    assert.equal(refreshAgentsSection(old), null);
    assert.ok(!fs.existsSync(path.join(old, 'CLAUDE.md')));
    for (const files of [
      {},
      {'AGENTS.md': '# Mine\n'},
      {'AGENTS.md': '<!-- BEGIN:react-native-gtk -->\n'},
    ]) {
      const root = appWith(files);
      assert.equal(refreshAgentsSection(root), null);
      assert.deepEqual(fs.readdirSync(root).sort(), Object.keys(files));
    }
  });

  it('stops at a section with one marker', () => {
    const root = appWith({'AGENTS.md': '<!-- BEGIN:react-native-gtk -->\nHalf.\n'});
    assert.throws(() => writeAgentsSection(root), /without the other/);
  });
});
