// `pnpm release`: sets the version of every published package, and the
// automation tool's crate, and opens the release's pull request. Merged, the
// Release workflow publishes the version (contributing/index.md).
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {defineConfig} from 'bumpp';

// Every published package has the same version, as create-react-native-gtk
// creates apps with its own.
const manifests = fs
  .globSync('packages/*/package.json')
  .filter(file => !(JSON.parse(fs.readFileSync(file, 'utf8')) as {private?: boolean}).private);

export default defineConfig({
  files: [...manifests, 'packages/automation/Cargo.toml', 'packages/automation/Cargo.lock'],
  commit: 'Release {version}',
  // On a branch release/v<version>, without a tag: publishing the version's
  // GitHub release makes it.
  pr: {
    // The commits since the last release, as their subjects say: bumpp's own
    // list reads them as Conventional Commits, which they aren't.
    body: ({oldVersion}) =>
      execFileSync('git', ['log', '--format=- %s', `v${oldVersion}..main`], {encoding: 'utf8'}),
  },
});
