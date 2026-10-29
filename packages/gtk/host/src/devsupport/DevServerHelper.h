#pragma once

#include "app/Options.h"
#include "devsupport/PackagerConnection.h"

#include <folly/dynamic.h>
#include <jsinspector-modern/InspectorPackagerConnection.h>
#include <libsoup/soup.h>

#include <functional>
#include <memory>
#include <optional>
#include <string>

namespace rngtk {

// Talks to Metro for the app, as Android's DevServerHelper does: where the
// app's bundle, Metro's messages and the debugger are, downloading the
// bundle, the connections to Metro's messages and to its inspector proxy,
// and opening the debugger. Its requests and connections run on the main
// loop. Main thread only.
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

  // HMRClient.setup's arguments, which turn on Fast Refresh once the bundle
  // runs.
  folly::dynamic hmrClientSetupArguments() const;

  // Downloads the bundle, in place of any download in progress, and calls
  // `done` with its source, or nothing when Metro does not give it. A
  // replaced download calls nothing.
  void downloadBundle(std::function<void(std::optional<std::string>)> done);

  // Connects to Metro's messages, once: `onReload` runs when Metro asks the
  // app to reload.
  void openPackagerConnection(std::function<void()> onReload);

  // Connects to Metro's inspector proxy, once, which connects React Native
  // DevTools to the pages React Native's inspector has, such as the app's.
  void openInspectorConnection();

  // Asks Metro to open React Native DevTools for the app.
  void openDebugger() const;

 private:
  std::string packagerConnectionUrl() const;
  std::string inspectorUrl() const;

  DevServer server_;
  std::string appName_;
  std::string deviceName_;
  std::string entry_;
  // Identifies the app on this machine to Metro and the debugger.
  std::string deviceId_;
  SoupSession* session_;
  // Cancels the download in progress, if any.
  GCancellable* download_{nullptr};
  std::unique_ptr<PackagerConnection> packagerConnection_;
  std::unique_ptr<
      facebook::react::jsinspector_modern::InspectorPackagerConnection>
      inspectorConnection_;
};

} // namespace rngtk
