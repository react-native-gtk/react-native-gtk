# Direction

What React Native GTK is for, and how we decide. It changes rarely. What comes next is in the
[roadmap](apps/website/src/content/docs/getting-started/roadmap.md), and what works today is in
the [components reference](apps/website/src/content/docs/reference/components.mdx).

## Why it exists

Building a good native Linux app is harder than it should be, and few people get to try. Millions
of developers, and the AI agents helping them, already know React Native, but it stops short of
Linux.

**React Native GTK makes it easy to build native Linux apps with React Native.** Knowing React is
enough to start, and the result is a real GTK app, not a webview.

## Who it's for

- **GNOME and open source developers**, who want building a GNOME app to be easy and fun. They come
  first: we can reach them, and the project's quality is judged by what they think of it.
- **React and React Native developers and companies**, who want to reach Linux with what they
  already know. We learn what they really need once there's something for them to try.
- **GTK developers who have never considered React Native**, and may assume it's a webview. We win
  them over with real widgets and real numbers.

## What it is

- **Native.** Real GTK and libadwaita widgets, GTK's input and accessibility, and the desktop's
  settings and portals.
- **Opinionated by default.** A new project gets one setup: libadwaita, its native navigation, and
  file-based routing. Most apps should never need to replace them.
- **Familiar.** It follows what React Native developers expect. Routing follows Expo Router's
  conventions, and packages follow Expo's JavaScript APIs where that makes sense.
- **Modular.** Each platform feature is its own package, such as notifications or secure storage.
- **Flatpak first.** Flatpak is the recommended way to ship, and native distro packages work too.
- **Open to agents.** Versioned Markdown docs ship with the packages, and agents can run an app,
  see it, and drive it.

## What it isn't

- **Not cross-desktop.** Apps use GTK and libadwaita. They run on other Linux desktops, but look
  like GNOME apps.
- **Linux only.** Windows and macOS have better options.
- **Not all of Expo.** We don't depend on Expo or add Linux to it. We're compatible where it helps.
- **Not everything in React Native.** We implement what real desktop apps need. Android and iOS
  having something isn't a reason on its own.

## How we decide

1. **Real apps decide.** What a typical GNOME app needs comes first.
2. **No dirty solutions.** When a shortcut for broad compatibility conflicts with a clean native
   result, native wins. A documented limitation beats a workaround we can't justify.
3. **The first run matters most.** Creating and running a first app must be fast and must explain
   anything that goes wrong. Nothing else matters if people leave at that step.
4. **Prove it.** A feature is done when a test shows it working with real input, and we've looked at
   the result.
5. **Follow React Native's platforms.** For anything React Native defines, do what Android and iOS
   do, and name things the same.
6. **Mirror libadwaita.** Components keep their libadwaita names, such as `HeaderBar` and `ActionRow`,
   unless a name is truly bad. Icons keep GNOME's names.
7. **Keep styling simple.** `StyleSheet` is the styling API. Adwaita's components mostly look as they
   are, and custom design is built with `View`, using the theme's colors through `PlatformColor`.

## What's in the monorepo

| Package | Purpose |
| --- | --- |
| `@react-native-gtk/gtk` | The platform, its host and its CLI support |
| `@react-native-gtk/adwaita` | libadwaita's components |
| `@react-native-gtk/adwaita-navigation` | React Navigation's navigators on them |
| `@react-native-gtk/router` | File-based routing, with Expo Router's conventions |
| `@react-native-gtk/icons` | GNOME's icons, imported like Lucide's and generated from its icon kit (CC0) |
| `@react-native-gtk/file-system` | Files and directories, and the desktop's file dialog |
| Portals | Freedesktop's portals: notifications; background planned |
| CLI | Creates a project and runs it, first checking the system |

The packages are MIT, so apps of any license can use them.

## Versions

Versions follow the React Native release the host is built on, such as `0.88.0-beta.1`, and all
packages are released together with the same version.

## Requirements

GTK 4.24, libadwaita 1.10, and x86_64 to start. Running an app checks them and says what's
missing. Flatpak apps get them from the GNOME runtime.

## Contributing

We want feedback and issues first. Code contributions wait until there's time to review them, and
the repository says so plainly.
