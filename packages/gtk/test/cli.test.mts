// What the CLI makes of an app's files, without building it: its project's
// configuration, and its Flatpak manifest.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {after, describe, it} from 'node:test';

import {appProject, dependencyConfig, projectConfig, usesFlatpak} from '../cli/config.js';
import {classifyAppLine, exitReport} from '../cli/devScreen.js';
import {buildOptions, metroPortFrom, parsePort, sessionEnvironment} from '../cli/development.js';
import {developmentManifest, flatpakManifest} from '../cli/flatpak/manifest.js';
import {refreshAgentsSection, writeAgentsSection} from '../cli/agentsSection.js';
import {writeDesktopFiles} from '../cli/desktopFiles.js';
import {PREBUILT_HOST_PACKAGE, hostCMake} from '../cli/prebuilt.js';
import {configureArgs} from '../cli/system.js';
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

  it("builds the app with the platform's project, and validates what it installs", () => {
    const commands = moduleNamed(manifestOf(PACKAGES), 'MyApp')['build-commands'];
    assert.ok(
      commands.some((command: string) =>
        command.includes(
          '-S /app/react-native-gtk-build/node_modules/@react-native-gtk/gtk/host/app -B /app/react-native-gtk-build/build/gtk -DRNGTK_APP_DIR=/app/react-native-gtk-build ',
        ),
      ),
    );
    assert.equal(commands.at(-1), 'appstreamcli validate-tree --no-net /app');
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

describe('buildOptions', () => {
  it('gives the build the network to compile the host without a prebuilt one', () => {
    assert.deepEqual(buildOptions(null), ['--share=network']);
  });

  it('keeps the build offline with a prebuilt host', () => {
    assert.deepEqual(buildOptions('/app/node_modules/@react-native-gtk/host-linux-x64'), []);
  });
});

// Serves `port` as Metro for the project in `projectRoot` does, or with null,
// as a server that isn't Metro.
async function serve(port: number, projectRoot: string | null) {
  const server = http.createServer((_request, response) => {
    if (projectRoot == null) {
      response.writeHead(404).end();
    } else {
      response.setHeader('X-React-Native-Project-Root', projectRoot);
      response.end('packager-status:running');
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen({host: 'localhost', port}, resolve);
  });
  return server;
}

// The first of `count` ports in a row that nothing listens on.
async function freePorts(count: number) {
  const free = (port: number) =>
    new Promise<boolean>(resolve => {
      const server = net.createServer();
      server.once('error', () => resolve(false));
      server.listen({host: 'localhost', port}, () => server.close(() => resolve(true)));
    });
  for (;;) {
    const first = 40000 + Math.floor(Math.random() * 20000);
    let all = true;
    for (let port = first; all && port < first + count; port++) {
      all = await free(port);
    }
    if (all) {
      return first;
    }
  }
}

describe("Metro's port", () => {
  const root = appWith({});
  const servers: net.Server[] = [];
  after(() => servers.forEach(server => server.close()));

  it('takes the first port when it is free', async () => {
    const first = await freePorts(1);
    assert.deepEqual(await metroPortFrom(root, first, {fixed: false}), {
      port: first,
      running: false,
    });
  });

  it("moves past another project's Metro, and anything else, to the next free port", async () => {
    const first = await freePorts(3);
    servers.push(await serve(first, '/elsewhere'), await serve(first + 1, null));
    assert.deepEqual(await metroPortFrom(root, first, {fixed: false}), {
      port: first + 2,
      running: false,
    });
  });

  it("finds this app's Metro, which runs already, past another's", async () => {
    const first = await freePorts(2);
    servers.push(await serve(first, '/elsewhere'), await serve(first + 1, root));
    assert.deepEqual(await metroPortFrom(root, first, {fixed: false}), {
      port: first + 1,
      running: true,
    });
  });

  it("keeps to the port it's given, which only this app's Metro may have", async () => {
    const first = await freePorts(2);
    servers.push(await serve(first, '/elsewhere'), await serve(first + 1, root));
    await assert.rejects(metroPortFrom(root, first, {fixed: true}), {
      message: `Port ${first} is taken by Metro for /elsewhere: stop it, or give another --port.`,
    });
    assert.deepEqual(await metroPortFrom(root, first + 1, {fixed: true}), {
      port: first + 1,
      running: true,
    });
  });

  it('reads --port', () => {
    assert.equal(parsePort('8090'), 8090);
    assert.throws(() => parsePort('80a'), {message: '--port is a port from 1 to 65535, not 80a.'});
    assert.throws(() => parsePort('70000'));
  });
});

describe('hostCMake', () => {
  const HOST = path.resolve(import.meta.dirname, '../host');
  const COMPILED = [
    'if(NOT TARGET rngtk::host)',
    `  add_subdirectory("${HOST}" rngtk-host)`,
    'endif()',
  ];
  const prebuiltFrom = (dir: string) => [
    'if(NOT TARGET rngtk::host)',
    `  set(RNGTK_PREBUILT_DIR "${dir}")`,
    `  include("${HOST}/cmake/PrebuiltHost.cmake")`,
    'endif()',
  ];
  const PACKAGE = `node_modules/${PREBUILT_HOST_PACKAGE}`;
  const HAS_PACKAGE = {[`${PACKAGE}/package.json`]: {}};
  const HAS_HOST = {...HAS_PACKAGE, [`${PACKAGE}/react-native-version.txt`]: '0.89.1'};

  it('compiles the host, unless asked for a prebuilt one', () => {
    assert.deepEqual(hostCMake(appWith(HAS_HOST), {}), {cmake: COMPILED, dependsOn: []});
  });

  it('builds against the prebuilt host it names', () => {
    assert.deepEqual(hostCMake(appWith({}), {prebuiltDir: '/prebuilt', findPrebuilt: true}), {
      cmake: prebuiltFrom('/prebuilt'),
      dependsOn: [],
    });
  });

  it("finds the app's prebuilt host, and depends on its package", () => {
    const root = appWith(HAS_HOST);
    const dir = path.join(root, PACKAGE);
    assert.deepEqual(hostCMake(root, {findPrebuilt: true}), {
      cmake: prebuiltFrom(dir),
      dependsOn: [dir],
    });
  });

  it('compiles the host while its package has no host, depending on the package', () => {
    const root = appWith(HAS_PACKAGE);
    assert.deepEqual(hostCMake(root, {findPrebuilt: true}), {
      cmake: COMPILED,
      dependsOn: [path.join(root, PACKAGE)],
    });
  });

  it('compiles the host without its package', () => {
    assert.deepEqual(hostCMake(appWith({}), {findPrebuilt: true}), {
      cmake: COMPILED,
      dependsOn: [],
    });
  });
});

describe('sessionEnvironment', () => {
  it("gives the app the session's Wayland display, language and formats", () => {
    assert.deepEqual(
      sessionEnvironment({
        WAYLAND_DISPLAY: 'wayland-1',
        LANG: 'de_DE.UTF-8',
        LANGUAGE: 'de:en',
        LC_TIME: 'it_IT.UTF-8',
        HOME: '/home/me',
        SSH_AUTH_SOCK: '/run/user/1000/ssh',
      }),
      [
        '--env=WAYLAND_DISPLAY=wayland-1',
        '--env=LANG=de_DE.UTF-8',
        '--env=LANGUAGE=de:en',
        '--env=LC_TIME=it_IT.UTF-8',
        '--unset-env=LC_ALL',
      ],
    );
  });

  it("passes the session's LC_ALL, and nothing empty or else", () => {
    assert.deepEqual(sessionEnvironment({LC_ALL: 'fr_FR.UTF-8', LANG: '', DISPLAY: ':0'}), [
      '--env=LC_ALL=fr_FR.UTF-8',
    ]);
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
  const APP = {'package.json': {name: 'from-package'}};
  const configOf = (gtk?: object) =>
    projectConfig(
      appWith({
        'package.json': {name: 'app'},
        'app.json': {name: 'A', gtk},
        'assets/icon.svg': '<svg/>',
        'metainfo.xml': '<component/>',
      }),
    );

  it("reads the app's name from app.json, then package.json", () => {
    assert.equal(
      projectConfig(appWith({...APP, 'app.json': {name: 'FromAppJson'}}))?.name,
      'FromAppJson',
    );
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

  it("reads the app's categories, none without its own", () => {
    assert.deepEqual(configOf()?.categories, []);
    assert.deepEqual(configOf({categories: ['Office', 'Science']})?.categories, [
      'Office',
      'Science',
    ]);
  });

  it("finds the app's icon from the app", () => {
    assert.equal(configOf()?.icon, null);
    assert.match(configOf({icon: './assets/icon.svg'})?.icon ?? '', /^\/.*\/assets\/icon\.svg$/);
  });

  it("finds the app's own metainfo from the app", () => {
    assert.equal(configOf()?.metainfo, null);
    assert.match(configOf({metainfo: './metainfo.xml'})?.metainfo ?? '', /^\/.*\/metainfo\.xml$/);
  });

  it("rejects a name that can't name an executable", () => {
    assert.throws(
      () => projectConfig(appWith({'package.json': {}, 'app.json': {name: 'My App'}})),
      /My App, cannot name an executable/,
    );
  });

  it('builds with Flatpak unless gtk.flatpak is false', () => {
    assert.ok(usesFlatpak(configOf()));
    assert.ok(usesFlatpak(configOf({flatpak: {finishArgs: ['--share=network']}})));
    assert.ok(!usesFlatpak(configOf({flatpak: false})));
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
    ['a title bar', {window: {titleBar: 'no'}}, /gtk\.window\.titleBar is "no", not true or false/],
    ['a new window', {newWindow: false}, /gtk\.newWindow is false/],
    ['a Flatpak setting', {flatpak: {modules: []}}, /gtk\.flatpak has modules/],
    ['permissions', {flatpak: {finishArgs: 'all'}}, /no list of strings/],
    ['Flatpak', {flatpak: true}, /gtk\.flatpak is true, not an object or false/],
    ['a category', {categories: ['Office;Science']}, /which isn't a category/],
    ['an icon', {icon: 'assets/icon.png'}, /not a path to a \.svg file/],
    ['a missing icon', {icon: 'missing.svg'}, /missing\.svg, which doesn't exist/],
    ['a metainfo', {metainfo: 'metainfo.json'}, /not a path to a \.xml file/],
    ['a missing metainfo', {metainfo: 'missing.xml'}, /missing\.xml, which doesn't exist/],
  ] as const) {
    it(`rejects ${title} it can't use`, () => {
      assert.throws(() => configOf(gtk), message);
    });
  }
});

describe('appProject', () => {
  // The CLI's configuration with only `project`, which may be wrong on purpose.
  const configWith = (project: object) =>
    ({project}) as unknown as Parameters<typeof appProject>[0];

  it('needs an application ID', () => {
    assert.throws(() => appProject(configWith({gtk: {}})), /application ID/);
    assert.equal(appProject(configWith({gtk: PROJECT})), PROJECT);
  });
});

describe('a build without Flatpak', () => {
  const ROOT = '/home/me/app';
  const BUILD_DIR = `${ROOT}/build/system/debug`;

  it("configures the platform's project with Clang, as an app of its own to the desktop", () => {
    const args = configureArgs(ROOT, BUILD_DIR, false);
    assert.deepEqual(args.slice(0, 5), [
      'cmake',
      '-S',
      'node_modules/@react-native-gtk/gtk/host/app',
      '-B',
      BUILD_DIR,
    ]);
    for (const arg of [
      `-DRNGTK_APP_DIR=${ROOT}`,
      '-DCMAKE_CXX_COMPILER=clang++',
      '-DCMAKE_BUILD_TYPE=Debug',
      '-DRNGTK_APPLICATION_ID_SUFFIX=.Devel',
    ]) {
      assert.ok(args.includes(arg), arg);
    }
  });

  it('compiles the host, as the prebuilt one is for the SDK', () => {
    for (const release of [false, true]) {
      assert.ok(!configureArgs(ROOT, BUILD_DIR, release).some(arg => arg.includes('PREBUILT')));
    }
  });

  it('builds a release for /usr, as the app itself', () => {
    const args = configureArgs(ROOT, BUILD_DIR, true);
    assert.ok(args.includes('-DCMAKE_BUILD_TYPE=Release'));
    assert.ok(args.includes('-DCMAKE_INSTALL_PREFIX=/usr'));
    assert.ok(!args.some(arg => arg.startsWith('-DRNGTK_APPLICATION_ID_SUFFIX')));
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

  it('says nothing when the app succeeds', () => {
    assert.deepEqual(exitReport(0, null, ['(App:12): Gtk-WARNING **: hidden']), []);
  });

  it('shows what it hid when the app fails', () => {
    const report = exitReport(1, null, ['(App:12): Gtk-WARNING **: cannot open display: :0']);
    assert.match(report[0], /The app exited with code 1/);
    assert.ok(report.some(line => line.includes('cannot open display: :0')));
    assert.ok(report.some(line => line.includes('--verbose')));
  });

  it('says which signal killed the app', () => {
    assert.match(exitReport(null, 'SIGSEGV', [])[0], /The app was killed by SIGSEGV/);
  });
});

describe('desktop files', () => {
  // The app's project, as projectConfig gives it, with `overrides`.
  const projectOf = (overrides: object = {}) =>
    ({
      name: 'MyApp',
      displayName: 'Tom & Jerry <Notes>',
      applicationId: 'org.example.MyApp',
      version: '1.2.0',
      newWindow: null,
      schemes: [],
      mimeTypes: [],
      categories: ['Utility'],
      ...overrides,
    }) as unknown as Parameters<typeof writeDesktopFiles>[0];
  const write = (project: Parameters<typeof writeDesktopFiles>[0], bindir = '/app/bin') => {
    const dir = fs.mkdtempSync(path.join(appsDir, 'generated-'));
    writeDesktopFiles(project, dir, bindir);
    return (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
  };

  it('writes the launcher and the D-Bus service, which start the installed app', () => {
    const read = write(
      projectOf({schemes: ['myapp'], mimeTypes: ['text/markdown'], newWindow: true}),
    );
    assert.equal(
      read('org.example.MyApp.desktop'),
      [
        '[Desktop Entry]',
        'Type=Application',
        'Name=Tom & Jerry <Notes>',
        'Exec=/app/bin/MyApp %U',
        'Icon=org.example.MyApp',
        'Terminal=false',
        'Categories=Utility;',
        'StartupNotify=true',
        'DBusActivatable=true',
        'SingleMainWindow=false',
        'MimeType=text/markdown;x-scheme-handler/myapp;',
        '',
      ].join('\n'),
    );
    assert.equal(
      read('org.example.MyApp.service'),
      '[D-BUS Service]\nName=org.example.MyApp\nExec=/app/bin/MyApp --gapplication-service\n',
    );
  });

  it('quotes an executable whose path needs it', () => {
    const read = write(projectOf(), '/opt/my apps/100%');
    assert.match(read('org.example.MyApp.desktop'), /^Exec="\/opt\/my apps\/100%%\/MyApp" %U$/m);
    assert.match(
      read('org.example.MyApp.service'),
      /^Exec="\/opt\/my apps\/100%\/MyApp" --gapplication-service$/m,
    );
  });

  it('lists the app in no category without its own', () => {
    const read = write(projectOf({categories: []}));
    assert.doesNotMatch(read('org.example.MyApp.desktop'), /^Categories=/m);
  });
});

describe('init-gtk', () => {
  it('gives the app an application ID from its words, and AGENTS.md', () => {
    const root = appWith({'package.json': {name: 'my-app'}, 'app.json': {name: 'my-app'}});
    initGtk.func([], {root} as unknown as Parameters<typeof initGtk.func>[1]);
    assert.deepEqual(fs.readdirSync(root).sort(), [
      'AGENTS.md',
      'CLAUDE.md',
      'app.json',
      'metainfo.xml',
      'package.json',
    ]);
    const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    assert.equal(appJson.gtk.applicationId, 'org.example.MyApp');
    assert.match(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), /BEGIN:react-native-gtk/);
  });

  it('gives the app a metainfo to start from, of app.json and package.json', () => {
    const root = appWith({
      'package.json': {name: 'notes', homepage: 'https://example.org/?a&b', license: 'MIT'},
      'app.json': {
        name: 'notes',
        displayName: 'Tom & Jerry',
        version: '1.2.0',
        gtk: {applicationId: 'com.example.Notes'},
      },
    });
    initGtk.func([], {root} as unknown as Parameters<typeof initGtk.func>[1]);
    const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    assert.equal(appJson.gtk.metainfo, './metainfo.xml');
    assert.deepEqual(appJson.gtk.categories, ['Utility']);
    const xml = fs.readFileSync(path.join(root, 'metainfo.xml'), 'utf8');
    assert.doesNotMatch(xml, /@[A-Z_]+@/);
    assert.match(xml, /<id>com\.example\.Notes<\/id>/);
    assert.match(xml, /<project_license>MIT<\/project_license>/);
    assert.match(xml, /<name>Tom &amp; Jerry<\/name>/);
    assert.match(xml, /<developer id="com\.example">/);
    assert.match(xml, /<url type="homepage">https:\/\/example\.org\/\?a&amp;b<\/url>/);
    assert.match(xml, /<launchable type="desktop-id">com\.example\.Notes\.desktop<\/launchable>/);
    assert.match(xml, /<release version="1\.2\.0" date="\d{4}-\d{2}-\d{2}"\/>/);
  });

  it("names the metainfo's app after package.json's name without one in app.json", () => {
    const root = appWith({'package.json': {name: 'notes'}, 'app.json': {}});
    initGtk.func([], {root} as unknown as Parameters<typeof initGtk.func>[1]);
    const xml = fs.readFileSync(path.join(root, 'metainfo.xml'), 'utf8');
    assert.match(xml, /<name>notes<\/name>/);
    assert.match(xml, /<release version="0\.1\.0" /);
  });

  it("keeps the app's own metainfo", () => {
    const files = {
      'package.json': {name: 'notes'},
      'app.json': {name: 'notes', gtk: {applicationId: 'com.example.Notes', metainfo: './m.xml'}},
      'm.xml': '<component/>',
    };
    const named = appWith(files);
    initGtk.func([], {root: named} as unknown as Parameters<typeof initGtk.func>[1]);
    assert.ok(!fs.existsSync(path.join(named, 'metainfo.xml')));
    const unnamed = appWith({
      ...files,
      'app.json': {name: 'notes', gtk: {applicationId: 'com.example.Notes'}},
      'metainfo.xml': '<component/>',
    });
    initGtk.func([], {root: unnamed} as unknown as Parameters<typeof initGtk.func>[1]);
    assert.equal(fs.readFileSync(path.join(unnamed, 'metainfo.xml'), 'utf8'), '<component/>');
    const appJson = JSON.parse(fs.readFileSync(path.join(unnamed, 'app.json'), 'utf8'));
    assert.equal(appJson.gtk.metainfo, undefined);
    assert.equal(appJson.gtk.categories, undefined);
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
