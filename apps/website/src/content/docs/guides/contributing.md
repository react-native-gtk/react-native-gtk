---
title: Contributing
description: How the repository is laid out, how a change is made and checked, and how React Native is upgraded.
---

This page is about working on React Native GTK itself. [Set up](/getting-started/setup/)
builds the host, [run an app](/getting-started/running/) runs the playground, and
[screenshot tests](/guides/testing/) checks a change.

## Repository

| Path | Contents |
| --- | --- |
| `packages/gtk` | The npm package: the `gtk` JavaScript, the CLI's `gtk` platform (`cli/`), the app template (`template/`), and the native host (`host/`) |
| `packages/adwaita` | The [Adwaita package](/guides/adwaita/) |
| `packages/create-react-native-gtk` | What creates a new app, and its template |
| `apps/playground` | A demo app, for trying features by hand |
| `apps/tests` | The screenshot tests: a screen per feature, the runner, and a native package for them (`test-package/`) |
| `apps/website` | This website (Astro and Starlight) |

## Making a change

The platform follows React Native's own platforms: for anything it implements, find what
Android and iOS do in the same place, follow it, and name things after it. Fix problems in
React Native itself with a pull request to React Native.

A change is complete with:

- **A test.** Each feature has a screen in `apps/tests/screens`, or extends one, and scenarios
  for its input in `apps/tests/scenarios`. Look at every new or changed reference before committing it.
- **Its documentation.** Document what is specific to GTK, and link to reactnative.dev for
  React Native's shared API. `apps/website/src/data/support.json` lists what works.
- **Checks.** The tests pass, `pnpm typecheck` passes, and the code is formatted.

## Formatting and CI

The code follows React Native's style: the JavaScript and TypeScript its Prettier options, which
oxfmt applies (`.oxfmtrc.jsonc`), and the C++ its `.clang-format`, with clang-format (from
`clang-tools-extra`), and the Rust rustfmt's defaults. `pnpm format` formats all three, and
`pnpm format:check` checks them, as does `pnpm typecheck` the TypeScript and, with Clippy, the
Rust. The Flow variants in `src-gtk/`, which oxfmt can't read, and the generated icons are left
as they are.

CI (`.github/workflows/ci.yml`) checks all of it, builds the host and runs the screenshot tests in a
Fedora 45 container, on every push to `main` and every pull request. It doesn't build for release
(`-DCMAKE_BUILD_TYPE=Release`), which has none of the development builds' code, as
`pnpm test:new-app` does, and doesn't run `pnpm test:styles`, which needs the GNOME SDK.

## JavaScript variants

The package is a copy of react-native's JavaScript, which `scripts/sync-react-native.mts`
makes when the workspace is installed (`pnpm sync` makes it again). Its `index.js`,
`Libraries/`, `src/` and `types_generated/` are generated: never edit them. The sync then adds the `.gtk.js`
variants that `overrides.json` lists:

- **`copies`**: an upstream `.android.js` or `.ios.js` file, reused as it is.
- **`patches`**: an upstream file with exact text replacements, such as `Platform.android.js`
  with `OS: 'gtk'`. Each replacement must match its `count`, so an upstream change to a
  patched line fails the sync.
- **`derived`**: a file written by hand in `src-gtk/`, with the upstream file it is based on
  and that file's SHA-256, so an upgrade flags upstream changes to it. Only when the changes
  are too large for a patch.

The sync copies react-native's TypeScript types too, `types_generated/`, which react-native
generates from its Flow sources, and `patches` type what gtk adds there, each patching its file in
place, such as `PlatformTypes.d.ts` with `gtk` among `Platform`'s platforms. They type
`react-native` in apps, which extend `typescript-config.json`
([TypeScript](/guides/native-packages/#typescript)).

To choose the base: a variant must call a native module the host provides, with the spec it
implements. Modules the host implements as Android does take Android's variant, such as
`Image` and `RCTNetworking`; those it implements as iOS does take iOS's, such as
`RCTAlertManager`. An API GTK has no
counterpart for takes the variant that does nothing, usually iOS's stub, such as
`ToastAndroid` or `BackHandler`, as a desktop has no back button. Upstream checks for
`Platform.OS === 'android'` take their other branch on `gtk`. `processColor` takes
Android's branch (a patch), as React Native's C++ module specs take colors as Android's do.

## Upgrading React Native

Each branch targets one React Native minor version, set in two places that must agree:
`baseVersion` in `overrides.json`, and the catalog in `pnpm-workspace.yaml`, which every
`package.json` refers to. The host builds React Native's C++ from the `react-native` package
that is installed.

1. Bump the versions, in `packages/create-react-native-gtk/template/package.json` too.
2. Run `pnpm install`. The sync fails or warns about modules without a `gtk` variant,
   removed base files, changed bases of hand-written files, and new exports of the
   `react-native` package.
3. Review each file it reports, then run `pnpm sync --update-hashes`.

Then build the host and run the tests: the host's C++ builds against the new release, and its
third-party libraries are pinned in `host/cmake/third-party-archives.json`, with their hashes, and
built with the CMake files in `host/cmake/third-party` where ReactAndroid has none that build
on Linux.

## Updating the icons

`packages/icons` is generated from GNOME's Icon Development Kit, whose commit is at the top of
`src/icons.ts`, and its generated files are committed:

```sh
git clone https://gitlab.gnome.org/Teams/Design/icon-development-kit.git
node packages/icons/scripts/generate.mts icon-development-kit
```

It needs `glib-compile-resources`, as each icon is compiled to a GResource, which the app gives GTK
from memory. It stops if two icons would have one component's name. It strips only what GTK has no use for, with
SVGO's plugins named in the script: its others would drop what gives an icon its states and
animations. Look at what `git diff` shows, as a removed icon breaks apps that use it.

## Updating the generated styles

The values the host and the packages take from GTK's and libadwaita's stylesheets, such as
PlatformColor's colors, the placeholders' opacity and the Adwaita package's typography, are never
copied by hand: they are generated from the stylesheets the libraries ship, as GResources, in the
GNOME SDK the platform targets, and the generated files are committed. `pnpm test:styles`
regenerates them and fails if they differ, so it fails after the platform raises its GNOME release
until they're written again:

```sh
node packages/gtk/scripts/generate-theme.mts
node packages/adwaita/scripts/generate-style.mts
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

CI doesn't build in the SDK, so before publishing, or after changing the CLI or the app's template,
test the whole path with `pnpm test:new-app`, which packs the packages, creates an app from them,
builds its Flatpak and runs it.

The package is only filled to publish, or to test this path, and git ignores what's in it.

## Conventions

- **TypeScript.** The apps and the workspace's scripts are TypeScript; the package's
  JavaScript is React Native's Flow, copied or patched, and stays so. Node runs the scripts
  as they are, stripping their types, so they use only syntax that can be stripped: no enums,
  namespaces or parameter properties. The apps follow React Native's app template.
- **CommonJS.** The CLI's code (`cli/`, and each package's `react-native.config.js`) is plain
  CommonJS, as it runs from `node_modules`, where Node strips no types.
- **The driver** (`packages/driver`) is TypeScript, as ES modules, which Node runs as they are
  in the repository. Packing it compiles them to `dist/`, which its `publishConfig` points the
  published package to, as Node strips no types in `node_modules`.
- **The website** uses GNOME's design language under the project's own name, never GNOME's
  logo or branding. Its screenshots are the tests' references, copied when it is built.
  Design documents are pages under [Architecture](/architecture/overview/).
