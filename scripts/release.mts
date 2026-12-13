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

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

// Semver's precedence: the numbers, then a prerelease before its release,
// then the prerelease's identifiers, numbers before words.
function compare(a: string, b: string): number {
  const [, ...x] = SEMVER.exec(a)!;
  const [, ...y] = SEMVER.exec(b)!;
  for (let i = 0; i < 3; i++) {
    const difference = Number(x[i]) - Number(y[i]);
    if (difference !== 0) return difference;
  }
  if (x[3] === undefined || y[3] === undefined) {
    return (x[3] === undefined ? 1 : 0) - (y[3] === undefined ? 1 : 0);
  }
  const p = x[3].split('.');
  const q = y[3].split('.');
  for (let i = 0; i < Math.min(p.length, q.length); i++) {
    if (p[i] === q[i]) continue;
    const pNumber = /^\d+$/.test(p[i]);
    const qNumber = /^\d+$/.test(q[i]);
    if (pNumber && qNumber) return Number(p[i]) - Number(q[i]);
    if (pNumber !== qNumber) return pNumber ? -1 : 1;
    return p[i] < q[i] ? -1 : 1;
  }
  return p.length - q.length;
}

const version = process.argv[2];
if (version === undefined || !SEMVER.test(version)) {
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
if (compare(version, current) <= 0) {
  fail(`${version} doesn't come after ${current}, the current version.`);
}

if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain') !== '') {
  fail('Run it on main, with nothing to commit.');
}
git('fetch', '--quiet', 'origin', 'main');
if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) {
  fail("main isn't origin's: pull it first.");
}

// The commits since the last release, which publishing its GitHub release
// tagged.
git('fetch', '--quiet', '--tags', 'origin');
if (execFileSync('git', ['tag', '--list', `v${current}`], {encoding: 'utf8'}) === '') {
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
execFileSync('git', ['push', '--set-upstream', 'origin', branch], {stdio: 'inherit'});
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
