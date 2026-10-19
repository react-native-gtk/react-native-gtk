#pragma once

// Runs a React Native app on GTK. Part of the host's public API, versioned
// with the platform.

#include <rngtk/Package.h>

#include <memory>
#include <string>
#include <vector>

namespace rngtk {

// What an app's executable runs: the app, as its app.json describes it, and
// its native packages. `react-native autolink-gtk` writes an app's
// (linkedApp()).
struct App {
  // The name the app registers its root component under (app.json's
  // `name`), or empty for the one the command line gives.
  std::string name;
  // The window's title (app.json's `displayName`), or empty for the name.
  std::string title;
  // The application's ID (app.json's `gtk.applicationId`), such as
  // org.example.MyApp, or empty for none. The desktop knows the app by it,
  // and a second launch shows the running app's window.
  std::string applicationId;
  // The bundle file the app runs unless the command line says otherwise,
  // relative to the executable's directory. Empty, or a file that does not
  // exist, as in a development build, loads the app from Metro.
  std::string bundle;
  std::vector<std::unique_ptr<Package>> packages;
};

// Runs `app`, or what the command line asks instead: another bundle, Metro,
// or another app name (see Options.h). Returns the process's exit status.
int runHost(int argc, char** argv, App app);

} // namespace rngtk
