#pragma once

#include <cstdint>
#include <optional>
#include <string>

namespace rngtk {

struct DevServer {
  std::string host;
  uint32_t port;
};

// What the command line asks the host to run.
struct Options {
  std::string appName;
  // Where the app comes from: Metro, with the bundle as a fallback when both
  // are set.
  std::optional<DevServer> devServer;
  std::string bundlePath;
  // The entry file Metro bundles, without its extension.
  std::string entry;
};

// Parses the command line, or prints why it cannot. `defaultAppName` is the
// app the command line need not name, or empty for none; `defaultBundle` is
// the bundle file to load without --bundle or --dev-server, or empty to load
// from Metro.
std::optional<Options> parseOptions(
    int argc,
    char** argv,
    const std::string& defaultAppName,
    const std::string& defaultBundle);

} // namespace rngtk
