#pragma once

#include "Options.h"
#include "WindowState.h"
#include "images/ImageLoader.h"
#include "mounting/GtkMountingManager.h"
#ifdef RNGTK_DEV
#include "devsupport/DevUI.h"
#endif

#include <react/nativemodule/TurboModuleProvider.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/utils/ContextContainer.h>
#include <react/utils/RunLoopObserverManager.h>

#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <unordered_set>

namespace facebook::react {
class TurboModule;
} // namespace facebook::react

namespace rngtk {

#ifdef RNGTK_DEV
class DevServerHelper;
class ReactHostInspectorTarget;
#endif

// Sets the feature flags the host needs. Call before anything reads a flag.
void overrideFeatureFlags();

// Holds what React Native's C++ needs from the host: the default font and the
// image loader, and for the host's component views, the window state.
std::shared_ptr<const ContextContainer> createContextContainer(
    const std::shared_ptr<ImageLoader>& imageLoader,
    const std::shared_ptr<const WindowState>& windowState);

// Runs React Native for the app, as Android's ReactHostImpl and iOS's RCTHost
// do: the React instance, with its JavaScript thread, scheduler and native
// modules, and the app's surfaces; in development builds, while the app runs
// from Metro, also reloading, Fast Refresh and the debugger. Main thread
// only, unless said otherwise.
class ReactHost : public std::enable_shared_from_this<ReactHost> {
 public:
  struct Config {
    Options options;
    std::shared_ptr<const ContextContainer> contextContainer;
    std::shared_ptr<GtkMountingManager> mountingManager;
    std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
    // Creates the providers of each React instance's native modules, which
    // React Native asks before the host's own and its defaults: an
    // instance's modules can share what is theirs.
    std::function<TurboModuleProviders()> modules;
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
  // Loads the app from Metro again, with its running surfaces, as Metro and
  // DevSettings.reload ask. Any thread.
  void reload();
#endif

  void startSurface(
      SurfaceId surfaceId,
      const std::string& moduleName,
      const LayoutConstraints& layoutConstraints,
      const LayoutContext& layoutContext);
  void setSurfaceConstraints(
      SurfaceId surfaceId,
      const LayoutConstraints& layoutConstraints,
      const LayoutContext& layoutContext);
  void stopSurface(SurfaceId surfaceId);
  bool isSurfaceRunning(SurfaceId surfaceId) const;
  std::unordered_set<SurfaceId> runningSurfaces() const;

 private:
  // A React instance: its JavaScript thread, the instance and its scheduler,
  // which go together.
  struct Instance;

#ifdef RNGTK_DEV
  // While the app runs from Metro, creates the app's target for React Native
  // DevTools, and connects to Metro's messages and inspector proxy, once.
  void startDevSupport();
  // Downloads the bundle from Metro and runs it, with the bundle file as the
  // fallback.
  void loadFromDevServer(std::function<void(bool loaded)> onLoaded);
#endif
  void createInstance();
  // Detaches the instance from the host and its views, and returns it for
  // destroying, which waits for its JavaScript thread to stop.
  std::unique_ptr<Instance> detachInstance();
  // Runs the bundle file. Returns whether it could read it.
  bool loadBundleFile();

  // The native modules the host provides with `instance`, as Android's
  // CoreReactPackage does. On the instance's JavaScript thread.
  std::shared_ptr<TurboModule> createInstanceModule(
      const Instance& instance,
      const std::string& name,
      const std::shared_ptr<CallInvoker>& jsInvoker);

  const Config config_;
#ifdef RNGTK_DEV
  // While the app runs from Metro.
  std::unique_ptr<DevServerHelper> devServerHelper_;
  std::unique_ptr<ReactHostInspectorTarget> inspectorTarget_;
#endif

  std::unique_ptr<Instance> instance_;
  // Destroys the instance a reload replaced, off the main thread, so the
  // window never waits for its JavaScript to stop.
  GThread* teardown_{nullptr};
  // The script the instance runs, Metro's bundle URL or the bundle file's
  // URI, which SourceCode reports. Set before the script loads.
  std::string sourceUrl_;
};

} // namespace rngtk
