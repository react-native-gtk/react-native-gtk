// What the CLI makes of an app's files, without building it: its project's
// configuration, and its Flatpak manifest.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {after, describe, it} from 'node:test';

const require = createRequire(import.meta.url);
const {appName, flatpakProject, projectConfig} = require('../cli/config.js');
const {flatpakManifest} = require('../cli/flatpak-manifest.js');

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

function manifestOf(packages: object, project: object = PROJECT) {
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

  it("compiles the host, and builds against it, without a prebuilt one", () => {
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

  it("finds a dependency where Node would, nested before hoisted", () => {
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
      'a linked package',
      {...PACKAGES, 'node_modules/linked': {link: true, resolved: '../linked'}},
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

  it('asks for a lockfile', () => {
    assert.throws(() => flatpakManifest(appWith({}), PROJECT), /npm install/);
  });
});

describe('projectConfig', () => {
  const APP = {'gtk/CMakeLists.txt': '', 'package.json': {name: 'from-package'}};

  it('finds no project without gtk/', () => {
    assert.equal(projectConfig(appWith({'package.json': {}})), null);
  });

  it("reads the app's name from app.json, then package.json", () => {
    assert.equal(appName(appWith({...APP, 'app.json': {name: 'FromAppJson'}})), 'FromAppJson');
    assert.equal(projectConfig(appWith(APP)).name, 'from-package');
  });

  for (const [title, gtk, message] of [
    ['an application ID', {applicationId: 'nodots'}, /no application ID/],
    ['a window size', {window: {width: -1}}, /not a number of pixels/],
    ['a window setting', {window: {depth: 1}}, /gtk\.window has depth/],
    ['a Flatpak setting', {flatpak: {modules: []}}, /gtk\.flatpak has modules/],
    ['permissions', {flatpak: {finishArgs: 'all'}}, /no list of strings/],
  ] as const) {
    it(`rejects ${title} it can't use`, () => {
      assert.throws(
        () => projectConfig(appWith({...APP, 'app.json': {name: 'A', gtk}})),
        message,
      );
    });
  }
});

describe('flatpakProject', () => {
  it('needs a project, with an application ID', () => {
    assert.throws(() => flatpakProject({project: {}}), /init-gtk/);
    assert.throws(() => flatpakProject({project: {gtk: {}}}), /application ID/);
    assert.equal(flatpakProject({project: {gtk: PROJECT}}), PROJECT);
  });
});
