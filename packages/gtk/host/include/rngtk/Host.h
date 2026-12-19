#pragma once

// Runs a React Native app on GTK. Part of the host's public API, versioned
// with the platform.

#include <rngtk/Package.h>

#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// A window's size, in logical pixels, its title bar included.
struct WindowSize {
  int width;
  int height;
};

// What an app's executable runs: the app, as its app.json describes it, and
// its native packages. `react-native generate-gtk` writes an app's
// (linkedApp()).
struct App {
  // The name the app registers its root component under (app.json's
  // `name`), or empty for the one the command line of a development build
  // gives.
  std::string name;
  // The windows' title, and the name the desktop and assistive technologies
  // know the app by (app.json's `displayName`), or empty for the name.
  std::string title;
  // The application's ID (app.json's `gtk.applicationId`), such as
  // org.example.MyApp, or empty for none. The desktop knows the app by it,
  // and a second launch shows the running app's active window.
  std::string applicationId;
  // The app's version (app.json's `version`), which `--version` prints.
  std::string version;
  // A window's size as it opens (app.json's `gtk.window`: `width` and
  // `height`).
  WindowSize windowSize{.width = 800, .height = 600};
  // The least size the user can resize a window to (`minimumWidth` and
  // `minimumHeight`), or -1 for the window's own: what its content needs,
  // which React Native's layout does not tell GTK, and at least 360 by 200,
  // as libadwaita's windows are.
  WindowSize minimumWindowSize{.width = -1, .height = -1};
  // Whether a window has a title bar (`titleBar`): a header bar with the
  // window's title and its controls, above the app's content. Without one,
  // as in libadwaita's apps, the app shows its own header bars.
  bool windowTitleBar = true;
  // The component GNOME Shell's "New Window" opens in a window of its own
  // (app.json's `gtk.newWindow`), empty for the app's, or nothing for none:
  // the app has one main window then, which JavaScript can open others
  // beside.
  std::optional<std::string> newWindow;
  // The file a development build has Metro bundle the app from, relative to
  // the app's directory and without its extension (package.json's `main`), or
  // empty for index. `--entry` can replace it.
  std::string entry;
  // The bundle file the app runs, relative to the executable's directory. A
  // development build loads the app from Metro without one, or while the file
  // does not exist.
  std::string bundle;
  std::vector<std::unique_ptr<Package>> packages;
};

// Runs `app` as a GtkApplication, which parses the command line: a release
// build takes only GApplication's own options, as Android's and iOS's apps
// take none, and a development build can also run another bundle, Metro or
// another app name (see Options.h). Ends the process with its exit status,
// once GTK's application has: without destroying what React Native's
// JavaScript threads may still be using as they stop.
[[noreturn]] void runHost(int argc, char** argv, App app);

} // namespace rngtk
