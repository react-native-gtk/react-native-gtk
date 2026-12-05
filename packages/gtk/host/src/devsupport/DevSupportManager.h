#pragma once

#include "app/Options.h"
#include "runtime/TurboModuleManager.h"

#include <jserrorhandler/JsErrorHandler.h>

#include <functional>
#include <memory>
#include <optional>
#include <string>

namespace facebook::react {
class ReactInstance;
namespace jsinspector_modern {
class HostTarget;
} // namespace jsinspector_modern
} // namespace facebook::react

namespace rngtk {

class AppWindow;
class DesktopSettings;
class GtkMountingManager;
class ImageLoader;
class ReactHost;
class ReactSurface;
class WindowState;

// What the React host does differently while developing, as Android's
// DevSupportManager: loading the app from Metro, with reload, Fast Refresh
// and React Native DevTools, LogBox, the dev UI and the development aids.
// Development (Debug) builds have one that does all that
// (DebugDevSupportManager.cpp), release builds one that does nothing
// (ReleaseDevSupportManager.cpp), as Android's ReleaseDevSupportManager.
// Main thread only, unless said otherwise.
class DevSupportManager {
 public:
  struct Params {
    // What the command line asks for: Metro, the app's name and entry file.
    Options options;
    // The window's title, which names the app in React Native DevTools.
    std::string title;
    // The window, which shows LogBox and the dev UI over the app, and
    // outlives the manager.
    AppWindow& window;
    std::shared_ptr<GtkMountingManager> mountingManager;
    std::shared_ptr<const WindowState> windowState;
    std::shared_ptr<const DesktopSettings> desktopSettings;
    // Whose loads the driver's settling waits for.
    std::shared_ptr<ImageLoader> imageLoader;
  };

  // A script Metro gave, and the URL it came from.
  struct Script {
    std::string source;
    std::string url;
  };

  virtual ~DevSupportManager() = default;

  // Where the app loads from while developing, such as localhost:8081, or
  // nothing when it does not load from Metro.
  virtual std::optional<std::string> devServerAddress() const = 0;

  // Starts with the React host, which the manager reloads, and which runs
  // LogBox's surface. Call before the host loads the app.
  virtual void attach(const std::shared_ptr<ReactHost>& host) = 0;

  // The app's page for React Native DevTools, which each React instance
  // registers with, or null.
  virtual facebook::react::jsinspector_modern::HostTarget* inspectorTarget()
      const = 0;

  // Gets the app's script from Metro, and calls `done` with it, or with
  // nothing when the app does not load from Metro, or Metro does not give
  // it: the host then runs the bundle file. A download that another
  // replaces calls nothing.
  virtual void downloadScript(
      std::function<void(std::optional<Script> script)> done) = 0;

  // After a script from Metro runs in `instance`: turns on Fast Refresh.
  virtual void onScriptLoaded(facebook::react::ReactInstance& instance) = 0;

  // With each new React instance: the native modules that only development
  // builds give it, such as LogBox's, which shows the instance's errors.
  virtual TurboModuleManager::InstanceModules onInstanceCreated() = 0;

  // As the React instance goes, replaced or as the app ends: what showed its
  // errors goes with it.
  virtual void onInstanceDetached() = 0;

  // An error in the app's JavaScript, which a development build shows in
  // LogBox, and a fatal one ends a release build with, as on Android and
  // iOS. Any thread.
  virtual void handleJsError(
      const facebook::react::JsErrorHandler::ProcessedError& error) = 0;

  // Once the app's JavaScript runs in `surface`.
  virtual void onAppLoaded(ReactSurface& surface) = 0;
};

// The development or release manager, as the build is.
std::shared_ptr<DevSupportManager> createDevSupportManager(
    DevSupportManager::Params params);

} // namespace rngtk
