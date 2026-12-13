/**
 * Opens a release's pull request: sets the version of every published package,
 * and the automation tool's crate, commits it on a branch release/v<version>,
 * pushes it, and opens its pull request, which lists the commits since the last
 * release. Merged, the Release workflow publishes the version
 * (contributing/index.md). It runs on a clean main that is origin's.
 *
 * Usage: node scripts/release.mts <version>
 */

import {execFileSync} from 'node:child_process';
import fs from 'node:fs';

function git(...args: string[]): string {
  return execFileSync('git', args, {encoding: 'utf8'}).trim();
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const version = process.argv[2];
if (version === undefined || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  fail('Usage: pnpm release <version>, such as 0.89.0-alpha.1');
}

// Every published package has the same version, as create-react-native-gtk
// creates apps with its own.
const manifests = fs
  .globSync('packages/*/package.json')
  .filter(file => !(JSON.parse(fs.readFileSync(file, 'utf8')) as {private?: boolean}).private);
const current = (
  JSON.parse(fs.readFileSync('packages/gtk/package.json', 'utf8')) as {version: string}
).version;
if (version === current) {
  fail(`${version} is the current version.`);
}

if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain') !== '') {
  fail('Run it on main, with nothing to commit.');
}
git('fetch', '--quiet', '--tags', 'origin', 'main');
if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) {
  fail("main isn't origin's: pull it first.");
}

// The commits since the last release, which publishing its GitHub release
// tagged.
if (git('tag', '--list', `v${current}`) === '') {
  fail(`v${current} has no tag: publish its GitHub release first.`);
}
const body = git('log', '--format=- %s', `v${current}..HEAD`);

function setVersion(file: string, pattern: RegExp, replacement: string): void {
  const text = fs.readFileSync(file, 'utf8');
  if (!pattern.test(text)) fail(`No version in ${file}.`);
  fs.writeFileSync(file, text.replace(pattern, replacement));
}
for (const file of manifests) {
  setVersion(file, /^ {2}"version": ".*",$/m, `  "version": "${version}",`);
}
setVersion('packages/automation/Cargo.toml', /^version = ".*"$/m, `version = "${version}"`);
setVersion(
  'packages/automation/Cargo.lock',
  /^(name = "rngtk-automation"\nversion = )".*"$/m,
  `$1"${version}"`,
);

const branch = `release/v${version}`;
const title = `Release ${version}`;
git('switch', '--quiet', '--create', branch);
git('commit', '--quiet', '--all', '--message', title);
git('push', '--quiet', 'origin', branch);
git('switch', '--quiet', 'main');

try {
  execFileSync(
    'gh',
    ['pr', 'create', '--base', 'main', '--head', branch, '--title', title, '--body', body],
    {
      stdio: 'inherit',
    },
  );
} catch {
  // Without gh, the link that opens it.
  const repository = git('remote', 'get-url', 'origin').replace(/^.*github\.com[:/]|\.git$/g, '');
  const query = new URLSearchParams({expand: '1', title, body});
  console.log(
    `Open the pull request: https://github.com/${repository}/compare/main...${branch}?${query}`,
  );
}
