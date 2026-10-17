# React Native GTK

An out-of-tree React Native platform for Linux, rendered with GTK 4. Published as
`@melix99/react-native-gtk`, with `Platform.OS === 'gtk'`. It is not a fork of React Native:
never copy upstream code except through the mechanisms below.

## How the platform plugs into React Native

- **JavaScript.** `packages/react-native-gtk/react-native.config.js` registers the `gtk` platform with
  `npmPackageName`. When bundling for `gtk`, the CLI rewrites every `react-native` and
  `react-native/*` import to this package, so the package has to hold a full copy of react-native's
  JavaScript. `scripts/sync-react-native.js` builds that copy from the installed `react-native`
  package (it runs on `yarn install`), then adds the `.gtk.js` variants:
  - files in `src-gtk/`, written by hand;
  - `copies` in `overrides.json`, upstream `.android.js` or `.ios.js` files reused unchanged.

  `index.js`, `Libraries/` and `src/` in the package are generated and git-ignored. Never edit them.
- **C++.** The host in `packages/react-native-gtk/host` builds on upstream's `ReactCxxPlatform`
  (`vendor/react-native/packages/react-native/ReactCxxPlatform`): `ReactHost` runs React Native,
  and the GTK backend implements `IMountingManager` (`react/renderer/uimanager/IMountingManager.h`).
  Upstream's Fantom test runner (`vendor/react-native/private/react-native-fantom/tester`) is the
  reference for building ReactCommon and ReactCxxPlatform with CMake on Linux.

## Choosing the base for a `.gtk.js` variant

`ReactCxxPlatform` implements the Android flavour of native module specs (`PlatformConstantsAndroid`,
`ImageLoaderAndroid`, `NetworkingAndroid`). Start from the `.android.js` variant when the module talks
to native code, and from the `.ios.js` no-op stub for Android-only APIs (`ToastAndroid`,
`DrawerLayoutAndroid`). Note that runtime `Platform.OS === 'android'` checks in upstream code take
their non-Android branch on `gtk`.

When a reused variant needs changes, move it from `copies` to a file in `src-gtk/` and add a
`derived` entry with the upstream base file and its SHA-256, so upgrades flag upstream changes.

## React Native version

Each branch targets one React Native minor version, set in three places that must agree:
`overrides.json` `baseVersion`, the `react-native` versions in the `package.json` files, and the
`vendor/react-native` submodule tag. To upgrade:

1. Bump the versions and move the submodule to the new release tag.
2. `yarn install`. The sync fails or warns about modules without a `gtk` variant, removed base
   files, changed bases of hand-written files, and new upstream package exports.
3. Review each reported file, then run `yarn sync --update-hashes`.

Fix problems in upstream code with a pull request to React Native, not with a local patch.

## Commands

| Command | Purpose |
| --- | --- |
| `yarn install` | Install dependencies and generate the platform package's JavaScript |
| `yarn sync` | Regenerate the platform package's JavaScript |
| `yarn bundle:gtk` | Bundle the playground app for `gtk` into `apps/playground/build/` |
| `yarn start` | Start Metro for the playground app |
| `cmake -S packages/react-native-gtk/host -B build/host -G Ninja && cmake --build build/host` | Build the native host |
