#pragma once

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

// What the command line asks the host to run.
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

// Parses the command line, or prints why it cannot. `defaultAppName` is the
// app the command line need not name, or empty for none; `defaultBundle` is
// the bundle file to load without --bundle or --dev-server, or empty for
// none: a development build then loads from Metro.
std::optional<Options> parseOptions(
    int argc,
    char** argv,
    const std::string& defaultAppName,
    const std::string& defaultBundle);

} // namespace rngtk
