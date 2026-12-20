---
title: Contributing
description: How the repository is laid out, how a change is made and checked, and how React Native is upgraded.
sidebar:
  label: Overview
---

This page is about working on React Native GTK itself. [Build the repository](/contributing/setup/)
builds the host and the apps, [run an app](/contributing/running/) runs one, and
[screenshot tests](/contributing/testing/) checks a change.

## Repository

| Path | Contents |
| --- | --- |
| `packages/gtk` | The npm package: the `gtk` JavaScript, the CLI's `gtk` platform (`cli/`), the app template (`template/`), and the native host (`host/`) |
| `packages/widgets` | The [widgets package](/guides/widgets/) |
| `packages/navigation` | React Navigation's navigators on its components |
| `packages/router` | [File-based routing](/guides/routing/) on those navigators |
| `packages/icons` | GNOME's [symbolic icons](/guides/icons/) |
| `packages/clipboard` | The [clipboard](/guides/clipboard/) |
| `packages/file-system` | [Files and directories](/guides/file-system/) |
| `packages/notifications` | The desktop's [notifications](/guides/notifications/) |
| `packages/sqlite` | SQLite databases and a key-value store, for [storage](/guides/storage/) |
| `packages/video` | [Video](/guides/video/), played with GStreamer |
| `packages/jest-preset` | Apps' [Jest preset](/guides/testing-apps/), and the tests of the packages' mocks |
| `packages/automation` | The automation tool, which runs an app on a headless desktop and [drives it](/guides/driving/) |
| `packages/create-react-native-gtk` | What creates a new app, and its template |
| `packages/host-linux-x64`, `packages/automation-linux-x64` | The prebuilt [host](#the-prebuilt-host) and automation tool |
| `apps/tests` | The screenshot tests: a screen per feature, the runner, and a native package for them (`test-package/`) |
| `apps/benchmarks` | The [benchmarks](/contributing/testing/#benchmarks) |
| `apps/website` | This website (Astro and Starlight) |

## Making a change

The platform follows React Native's own platforms: for anything it implements, find what
Android and iOS do in the same place, follow it, and name things after it. Fix problems in
React Native itself with a pull request to React Native.

A change is complete with:

- **A test.** Each feature has a screen in `apps/tests/screens`, or extends one, and scenarios
  for its input in `apps/tests/scenarios`. Look at every new or changed reference before committing it.
- **Its documentation.** Document what is specific to GTK, and link to reactnative.dev for
  React Native's shared API, and keep the [Status](/getting-started/status/) page's gaps current.
  What a package exports has doc comments, which [the API reference](#the-api-reference) is made
  from.
- **Checks.** The tests pass, `pnpm typecheck` passes, and the code is formatted.

## The API reference

The [API reference](/api/gtk/) is written from the packages' code: their TypeScript, read with
the TypeScript compiler from each package's entry point, as an app imports it, and the `/** */`
doc comments on what it exports. None of its pages is written by hand, so a change to a
component's props is a change to its page. `apps/website/scripts/reference` makes it:

| File | What it does |
| --- | --- |
| `pages.mts` | The packages it documents, and of each, the exports with a page of their own, what shares a page, and each page's screenshot |
| `extract.mts` | Reads a package's exports: each one's kind, its props, members, signatures and types, and its doc comment |
| `plan.mts` | Places each export on a page, and knows where each is, for links |
| `render.mts` | Writes a page, in the website's dialect (`render-site.mts`, MDX with the components in `src/components/api`) or as Markdown (`render-markdown.mts`) |
| `integration.mts` | Writes the website's pages, git-ignored, in `src/content/docs/api`, before it builds, and again as the packages' code changes while `pnpm docs:dev` serves it |
| `icons.mts` | Reads each icon's SVG back from its module's GResource for the icons' gallery, and makes it a browser's |

The same pages ship as Markdown in `@react-native-gtk/gtk` (`scripts/docs.mts`), with the other
pages for apps.

### Doc comments

A doc comment is written for an app. Its first paragraph is the summary, which the package's
overview shows on its card, and the rest follows it on the page. It takes these tags, and any
other fails, so a typo doesn't show as text:

| Tag | |
| --- | --- |
| `@param name` | A function's parameter |
| `@returns` | What a function gives |
| `@default` | A prop's or an option's value without one. A native component's props take theirs from Codegen's `WithDefault`, and a parameter's from its initializer |
| `@example` | Code, in a fence, shown under the description |
| `@deprecated` | What to use instead, which the page shows ahead of the description |

`{@link Name}` links to another export the reference documents, or to its member, as
`{@link File.copy}`, and a link to nothing fails. Props a component takes from React Native's or
React Navigation's types, such as a view's, link to their docs, as `INHERITED` in `pages.mts` lists
them, rather than being listed again. Comments about how something works stay `//`.

### Adding an export

1. Export it from the package's entry point, with a doc comment on it and on each of its props,
   options and members.
2. A component gets a page of its own. A hook, a function, a class, an object or a type goes on its
   package's overview, unless `pages` in `pages.mts` gives it a page; its `with` puts the types it
   takes on that page too.
3. A component's page shows a screenshot of an app of its own, never a test's screen: add a
   screen to the tests app, such as `apps/tests/screens/ReferenceButtons.tsx`, with its
   scenarios, light and dark, in `apps/tests/scenarios`, and name its reference and its crop, in
   the reference's pixels, in `pages.mts`.
4. Run `pnpm test:reference`. It checks that every export of a package `DOCUMENTED` lists, with its
   props and members, has a doc comment, that the tags are known and the links reach something,
   and that the screenshots exist, with their crops inside them. `pnpm docs:dev` shows the page as
   you write it.

A new package goes in `PACKAGES` and `DOCUMENTED`, with a guide that links to its reference. Its
`omit` leaves out a module it generates that would add an export each, as the icons package's
icons would.

## Formatting and CI

The code follows React Native's style: the JavaScript and TypeScript its Prettier options, which
oxfmt applies (`.oxfmtrc.jsonc`), and the C++ its `.clang-format`, with clang-format (from
`clang-tools-extra`), and the Rust rustfmt's defaults. `pnpm format` formats all three, and
`pnpm format:check` checks them, as does `pnpm typecheck` the TypeScript and, with Clippy, the
Rust. The Flow overrides in `overrides/`, which oxfmt can't read, and the generated icons are left
as they are.

CI (`.github/workflows/ci.yml`) checks all of it, builds the host and runs the screenshot tests in a
Fedora 45 container, on every push to `main` and every pull request. It doesn't build for release
(`-DCMAKE_BUILD_TYPE=Release`), which has none of the development builds' code, as
`pnpm test:new-app` does, and doesn't run `pnpm test:styles`, which needs the GNOME SDK.

## JavaScript variants

The package's JavaScript is react-native's, from the `react-native` the app has, with the
platform's own `.gtk.js` variants in place of the modules at the same paths: on gtk,
`overrides/Libraries/Utilities/Platform.gtk.js` is react-native's `Libraries/Utilities/Platform`.
Metro resolves them through the app's config, which `metro-config` makes (`withGtk`), and Jest
through the Jest preset's resolver, both with `resolver.js`. A variant is react-native's code: its
imports resolve as from the file it replaces, except relative imports that leave its directory,
which reach the rest of the package. `overrides.json` lists them:

- **`overrides`**: a file in `overrides/`, with the upstream file it was written from and that
  file's SHA-256, so an upgrade flags upstream changes to it: an Android or iOS variant reused as
  it is (`export {default} from './ToastAndroid.ios'`), or a file of gtk's own, as `Platform.gtk.js`
  is Android's with `OS: 'gtk'`. A plain `.js` file there is a module gtk adds, such as
  `NativePlatformConstantsGtk.js`.
- **`patches`**: an upstream file with exact text replacements, for small changes to a module all
  platforms share, such as `Text.js` with the theme's text color. Each replacement must match its
  `count`, so an upstream change to a patched line fails the sync. Prefer a patch to a copy of a
  shared module: the module keeps upstream's changes.

`scripts/sync-react-native.mts` writes the patched files into `patched/` when the workspace is
installed, or the package packed (`pnpm sync` writes them again), checks the overrides against the
installed `react-native`, and fails on a module with only Android and iOS variants and no gtk
one, which wouldn't resolve on gtk. It also writes `types/`, react-native's TypeScript types, which
react-native generates from its Flow sources, with `typePatches` that type what gtk adds, such as
`PlatformTypes.d.ts` with `gtk` among `Platform`'s platforms. They type `react-native` in apps,
which extend `typescript-config.json` ([TypeScript](/getting-started/existing-apps/#typescript)).
`patched/` and `types/` are generated: never edit them.

To choose the base: a variant must call a native module the host provides, with the spec it
implements. Modules the host implements as Android does take Android's variant, such as
`Image` and `RCTNetworking`; those it implements as iOS does take iOS's, such as
`RCTAlertManager`. An API GTK has no
counterpart for takes the variant that does nothing, usually iOS's stub, such as
`ToastAndroid` or `BackHandler`, as a desktop has no back button. Upstream checks for
`Platform.OS === 'android'` take their other branch on `gtk`. `processColor` takes
Android's branch (a patch), as React Native's C++ module specs take colors as Android's do.

## Upgrading React Native

Each branch targets one React Native release, set in places that must agree: `baseVersion` in
`overrides.json`, the catalog in `pnpm-workspace.yaml`, which every `package.json` refers to, and
the gtk package's peer dependency, as apps run their own `react-native`'s JavaScript on a host
built from that release. The host builds React Native's C++ from the `react-native` package
that is installed.

1. Bump the versions, in `packages/gtk/package.json`'s peer dependency and
   `packages/create-react-native-gtk/template/package.json` too.
2. Run `pnpm install`, then `pnpm update -r react-native`, as the lockfile keeps the old release
   for the packages that take any `react-native` (`*`). The sync fails on modules without a `gtk`
   variant, removed base files and patches that no longer match, and warns about the new version
   and the overrides whose base changed.
3. Update each patch and override it reports, then run `pnpm sync --update-hashes`.

Then build the host and run the tests: the host's C++ builds against the new release, and its
third-party libraries are pinned in `host/cmake/third-party-archives.json`, with their hashes, and
built with the CMake files in `host/cmake/third-party` where ReactAndroid has none that build
on Linux. Hermes' archive is the tag React Native names in `sdks/.hermesv1version`.

What a build doesn't check needs reading in the release's changes:

- **Feature flags.** The host's are the ones Android and iOS release with
  (`ReactNativeFeatureFlagsOverridesOSSStable`), with its own changes in `ReactHost.cpp`. A flag the
  release turns on needs what Android and iOS do for it, or an override that keeps it off, with why.
- **Components.** A component JavaScript starts to render, such as `SelectableParagraph` for
  selectable text, shows as an unimplemented view until the host registers it, as Android and iOS
  do (`CoreComponentsRegistry.cpp`, `RCTComponentViewFactory.mm`).

## Updating the icons

`packages/icons` is generated from GNOME's Icon Development Kit, whose commit is at the top of
`src/icons.js`, and its generated files are committed:

```sh
git clone https://gitlab.gnome.org/Teams/Design/icon-development-kit.git
node packages/icons/scripts/generate.mts icon-development-kit
```

It needs `glib-compile-resources`, as each icon is compiled to a GResource, which the app gives GTK
from memory. It stops if two icons would have one component's name. It strips only what GTK has no use for, with
SVGO's plugins named in the script: its others would drop what gives an icon its states and
animations. Look at what `git diff` shows, as a removed icon breaks apps that use it.

## Updating the generated styles

The values the host and the packages take from libadwaita's stylesheet, such as PlatformColor's
colors, the placeholders' opacity and the widgets package's typography, are never copied by hand:
they are generated from the stylesheet the library ships, as a GResource, in the
GNOME SDK the platform targets, and the generated files are committed. `pnpm test:styles`
regenerates them and fails if they differ, so it fails after the platform raises its GNOME release
until they're written again:

```sh
node packages/gtk/scripts/generate-theme.mts
node packages/widgets/scripts/generate-style.mts
```

It runs `gresource` in the SDK, through Flatpak. `packages/gtk/scripts/stylesheet.mts` reads a
stylesheet for each variant, light or dark, with high contrast or not, as GTK's media queries pick
its rules, and works out the colors: their `@define-color` and `var()` references, and
`color-mix()`. libadwaita's standalone colors, such as `accent-color`, it checks are
`adw_rgba_to_standalone`'s, which makes them at runtime, as the accent is the user's. A selector,
a property, a color function or a media query it doesn't know is an error, not a default, and so
is a value that differs between variants where the generated file has one. Look at what `git
diff` shows: it's what libadwaita changed.

## The prebuilt host

Apps use `@react-native-gtk/host-linux-x64` rather than compiling the host: one shared library,
`librngtk`, with the host, React Native's C++ and its libraries, in a debug and a release build,
with what packages need to compile against them. It's built in Flatpak's GNOME SDK, where apps build:

```sh
node packages/gtk/scripts/build-prebuilt.mts packages/host-linux-x64
```

CI doesn't build in the SDK, so after changing the CLI or the app's template, test the whole
path with `pnpm test:new-app`, as the [release](#releasing) does, which packs the packages, creates an app from them,
builds its Flatpak and runs it.

The package is only filled to publish, or to test this path, and git ignores what's in it.

## Releasing

Every package has the same version, as `create-react-native-gtk` creates apps with its own, and
the automation tool's crate has it too. To release one:

1. On an up-to-date `main`, run `pnpm release <version>` (`scripts/release.mts`). It sets the
   version in every published package and in the crate, commits it on a branch
   `release/v<version>`, pushes it, and opens its pull request, which lists the commits since the
   last release (or prints the link that opens it, without `gh`).
2. Merge the pull request when its checks have passed, which runs the Release workflow.
3. Write the notes of the draft release it makes, and publish it.

The workflow runs for a push to `main` that changes the version, which it releases if npm doesn't
have it yet. It builds the prebuilt host and automation tool in the SDK, runs `pnpm test:new-app`
on the packed packages, then publishes those same tarballs, with provenance, in dependency order,
and `create-react-native-gtk` last. Then it drafts the release of that commit, which publishing
it tags `v<version>`, with notes of the pull requests merged since the last release, grouped by
their labels (`.github/release.yml`): `enhancement`, `bug` and `documentation`, and the rest, but
for `internal`. A version already published is skipped, so a failed run can be run again. Run by
hand, from any branch, it only builds and tests.

The packages publish through npm's trusted publishing, which trusts `release.yml` and the `npm`
environment, which only `main` can deploy to, with no token. npm sets it up only for a package it
already has, so a new package's first version is published by hand, with `pnpm publish` in its
directory once its release pull request sets the version (the workflow then skips it), and the
package is then set to trust the workflow:

```sh
npm trust github <package> --file release.yml --repo react-native-gtk/react-native-gtk --env npm --allow-publish
```

## Conventions

- **TypeScript.** The apps and the workspace's scripts are TypeScript; the package's
  JavaScript is React Native's Flow, copied or patched, and stays so. Node runs the scripts
  as they are, stripping their types, so they use only syntax that can be stripped: no enums,
  namespaces or parameter properties. The apps follow React Native's app template.
- **CommonJS.** The CLI's code (`cli/`, and each package's `react-native.config.js`) is plain
  CommonJS, as it runs from `node_modules`, where Node strips no types.
- **The automation tool** (`packages/automation`) is Rust, and its client TypeScript, as ES modules, which
  Node runs as they are in the repository. Packing it compiles them to `dist/`, which its `publishConfig` points the
  published package to, as Node strips no types in `node_modules`.
- **The website** uses GNOME's design language under the project's own name, never GNOME's
  logo or branding. Its screenshots are the tests' references, copied when it is built.
  Its pages for apps are grouped by what an app's developer is doing (Start, Build, Develop,
  Ship), and its pages about the repository are under `contributing/`, with design documents
  in [How it works](/contributing/architecture/overview/).
