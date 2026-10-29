#pragma once

#include "app/Options.h"
#include "app/WindowState.h"
#include "mounting/GtkMountingManager.h"
#include "runtime/TurboModuleManager.h"
#ifdef RNGTK_DEV
#include "devsupport/DevUI.h"
#endif

#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/utils/ContextContainer.h>
#include <rngtk/Package.h>

#include <functional>
#include <memory>
#include <optional>
#include <span>
#include <string>

namespace rngtk {

#ifdef RNGTK_DEV
class DevServerHelper;
class ReactHostInspectorTarget;
#endif

// Sets the feature flags the host needs. Call before anything reads a flag.
void overrideFeatureFlags();

// Runs React Native for the app, as Android's ReactHostImpl and iOS's RCTHost
// do: the React instance, with its JavaScript thread, scheduler and native
// modules, and the app's surfaces; in development builds, while the app runs
// from Metro, also reloading, Fast Refresh and the debugger. Main thread
// only, unless said otherwise.
class ReactHost : public std::enable_shared_from_this<ReactHost> {
 public:
  struct Config {
    Options options;
    std::shared_ptr<const facebook::react::ContextContainer> contextContainer;
    std::shared_ptr<GtkMountingManager> mountingManager;
    // The app's packages, which provide each React instance's native
    // modules, and outlive the host.
    std::span<const std::unique_ptr<Package>> packages;
#ifdef RNGTK_DEV
    // The window's title, which names the app in React Native DevTools.
    std::string title;
    // What React Native shows while developing: the dev UI, and LogBox's
    // surface, which `showLogBox` starts and shows over the app's, and
    // `hideLogBox` hides and stops.
    std::shared_ptr<DevUI> devUI;
    std::function<void()> showLogBox;
    std::function<void()> hideLogBox;
#endif
  };

  explicit ReactHost(Config config);
  ~ReactHost();
  ReactHost(const ReactHost&) = delete;
  ReactHost& operator=(const ReactHost&) = delete;

  // Loads the app's JavaScript, from Metro, with the bundle file as the
  // fallback, or from the bundle file, then calls `onLoaded` with whether it
  // could.
  void load(std::function<void(bool loaded)> onLoaded);

#ifdef RNGTK_DEV
  // Loads the app from Metro again, with its running surfaces, as Metro, React
  // Native DevTools and DevSettings.reload ask, on the main thread if `host`
  // still runs then. Any thread: only the main thread holds the host.
  static void reload(const std::weak_ptr<ReactHost>& host);
#endif

  // The surfaces React Native runs, once load has started the React
  // instance: none runs before.
  void startSurface(
      facebook::react::SurfaceId surfaceId,
      const std::string& moduleName,
      const facebook::react::LayoutConstraints& layoutConstraints,
      const facebook::react::LayoutContext& layoutContext);
  void setSurfaceConstraints(
      facebook::react::SurfaceId surfaceId,
      const facebook::react::LayoutConstraints& layoutConstraints,
      const facebook::react::LayoutContext& layoutContext);
  void stopSurface(facebook::react::SurfaceId surfaceId);
  bool isSurfaceRunning(facebook::react::SurfaceId surfaceId) const;

 private:
  // A React instance: its JavaScript thread, the instance and its scheduler,
  // which go together.
  struct Instance;

#ifdef RNGTK_DEV
  // While the app runs from Metro, creates the app's target for React Native
  // DevTools, and connects to Metro's messages and inspector proxy, once.
  void startDevSupport();
  // Downloads the bundle from Metro and runs it, with the bundle file as the
  // fallback, in place of any download in progress, then calls `onLoaded_`.
  void loadFromDevServer();
#endif
  void createInstance();
  // Detaches the instance from the host and its views: quits its JavaScript
  // thread, without waiting for it, and destroys its scheduler. Returns what
  // is left of it, to destroy once its JavaScript has stopped.
  std::unique_ptr<Instance> detachInstance();
  // Runs the bundle file. Returns whether it could read it.
  bool loadBundleFile();

  // The native modules the host provides for `instance` itself, as
  // Android's CoreReactPackage does: the script it runs, its errors and, in
  // development builds, reloading and LogBox. They run on the instance's
  // JavaScript thread, and never hold the host there.
  TurboModuleManager::InstanceModules createInstanceModules(
      const Instance& instance);

  const Config config_;
#ifdef RNGTK_DEV
  // While the app runs from Metro.
  std::unique_ptr<DevServerHelper> devServerHelper_;
  std::unique_ptr<ReactHostInspectorTarget> inspectorTarget_;
  // What the load from Metro in progress calls once it ends.
  std::function<void(bool loaded)> onLoaded_;
#endif

  std::unique_ptr<Instance> instance_;
};

} // namespace rngtk
