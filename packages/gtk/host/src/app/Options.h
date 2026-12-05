#pragma once

#include <gio/gio.h>

#include <cstdint>
#include <optional>
#include <string>

namespace rngtk {

#ifdef RNGTK_DEV
struct DevServer {
  std::string host;
  uint32_t port;
};
#endif

// What the host runs: the app's own name and bundle, or, in development
// builds, what the command line asks for instead.
struct Options {
  std::string appName;
  std::string bundlePath;
#ifdef RNGTK_DEV
  // Metro, which development builds load the app from, with the bundle as a
  // fallback when both are set. Release builds run the bundle only, as on
  // Android and iOS.
  std::optional<DevServer> devServer;
  // The entry file Metro bundles, without its extension.
  std::string entry;
#endif
};

// Adds the host's options to the command line GApplication parses, with its
// own: in development builds, --bundle, --dev-server, --entry and --app, the
// name of the app to run. Release builds add none, as Android's and iOS's
// apps take none: they run the app they were built for, and GApplication's
// own options, such as D-Bus activation's, still work. In every build, the
// arguments left are the files and URIs GApplication opens. `defaultAppName` is
// the app the command line need not name, or empty for none; `defaultBundle` is
// the app's bundle file, or empty for none.
void addOptions(
    GApplication* application,
    const std::string& defaultAppName,
    const std::string& defaultBundle);

// What the command line asks for, from `options`, the dictionary
// GApplication::handle-local-options gets, or nothing, after printing why. A
// development build loads the app from Metro unless the command line gives a
// bundle, or the app's bundle exists, from `defaultEntry`, the app's entry
// file, unless --entry gives another.
std::optional<Options> readOptions(
    GVariantDict* options,
    const std::string& defaultAppName,
    const std::string& defaultBundle,
    const std::string& defaultEntry);

} // namespace rngtk
