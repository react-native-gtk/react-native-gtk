#pragma once

#include "Options.h"

#include <folly/dynamic.h>
#include <libsoup/soup.h>

#include <functional>
#include <optional>
#include <string>

namespace rngtk {

// Talks to Metro for the app, as Android's DevServerHelper does: where the
// app's bundle, Metro's messages and the debugger are, downloading the
// bundle, and opening the debugger. Its requests run on the main loop. Main
// thread only.
class DevServerHelper {
 public:
  // `appName` and `deviceName` name the app to Metro and the debugger;
  // `entry` is the entry file Metro bundles, without its extension.
  DevServerHelper(
      DevServer server,
      std::string appName,
      std::string deviceName,
      std::string entry);
  ~DevServerHelper();
  DevServerHelper(const DevServerHelper&) = delete;
  DevServerHelper& operator=(const DevServerHelper&) = delete;

  std::string bundleUrl() const;
  std::string packagerConnectionUrl() const;
  std::string inspectorUrl() const;

  // HMRClient.setup's arguments, which turn on Fast Refresh once the bundle
  // runs.
  folly::dynamic hmrClientSetupArguments() const;

  // Downloads the bundle, in place of any download in progress, and calls
  // `done` with its source, or nothing when Metro does not give it.
  void downloadBundle(std::function<void(std::optional<std::string>)> done);

  // Asks Metro to open React Native DevTools for the app.
  void openDebugger() const;

 private:
  DevServer server_;
  std::string appName_;
  std::string deviceName_;
  std::string entry_;
  // Identifies the app on this machine to Metro and the debugger.
  std::string deviceId_;
  SoupSession* session_;
  // Cancels the download in progress, if any.
  GCancellable* download_{nullptr};
};

} // namespace rngtk
