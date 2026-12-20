#pragma once

#include "app/MemoryWarnings.h"
#include "app/Options.h"
#include "devsupport/DevSupportManager.h"
#include "mounting/GtkMountingManager.h"
#include "runtime/TurboModuleManager.h"

#include <React/RendererCore.h>
#include <React/Utils.h>
#include <folly/dynamic.h>
#include <rngtk/Package.h>

#include <functional>
#include <memory>
#include <optional>
#include <span>
#include <string>

namespace rngtk {

// Sets the feature flags the host needs. Call before anything reads a flag.
void overrideFeatureFlags();

// Runs React Native for the app, as Android's ReactHostImpl and iOS's RCTHost
// do: the React instance, with its JavaScript thread, scheduler and native
// modules, and the app's surfaces. What it does differently while
// developing, such as loading from Metro, is its DevSupportManager's. Main
// thread only, unless said otherwise.
class ReactHost : public MemoryWarnings::Observer,
                  public std::enable_shared_from_this<ReactHost> {
 public:
  struct Config {
    Options options;
    std::shared_ptr<const facebook::react::ContextContainer> contextContainer;
    std::shared_ptr<GtkMountingManager> mountingManager;
    // The app's packages, which provide each React instance's native
    // modules, and outlive the host.
    std::span<const std::unique_ptr<Package>> packages;
    std::shared_ptr<DevSupportManager> devSupport;
  };

  explicit ReactHost(Config config);
  ~ReactHost() override;
  ReactHost(const ReactHost&) = delete;
  ReactHost& operator=(const ReactHost&) = delete;

  // Loads the app's JavaScript, from Metro, with the bundle file as the
  // fallback, or from the bundle file, then calls `onLoaded` with whether it
  // could.
  void load(std::function<void(bool loaded)> onLoaded);

  // Loads the app again, in a new React instance, which runs the surfaces
  // that were running, as Android's ReactHostImpl.reload: the dev support
  // manager does, as Metro, React Native DevTools and DevSettings.reload ask.
  void reload();

  // The surfaces React Native runs, once load has started the React
  // instance: none runs before.
  void startSurface(
      facebook::react::SurfaceId surfaceId,
      const std::string& moduleName,
      const folly::dynamic& initialProps,
      const facebook::react::LayoutConstraints& layoutConstraints,
      const facebook::react::LayoutContext& layoutContext);
  void setSurfaceConstraints(
      facebook::react::SurfaceId surfaceId,
      const facebook::react::LayoutConstraints& layoutConstraints,
      const facebook::react::LayoutContext& layoutContext);
  void stopSurface(facebook::react::SurfaceId surfaceId);
  bool isSurfaceRunning(facebook::react::SurfaceId surfaceId) const;
  // Lays the surface's text out again once the fonts change: commits its
  // shadow tree as it is, which TextFontsCommitHook marks the text in.
  void remeasureSurface(facebook::react::SurfaceId surfaceId);

  // What calls the React instance's JavaScript, as its native modules' does,
  // or null before load has started it.
  std::shared_ptr<facebook::react::CallInvoker> jsInvoker() const;

  // Calls `methodName` of the React instance's JavaScript module
  // `moduleName`, once its script has run, as the dev support manager asks
  // HMRClient. Without an instance, nothing.
  void callFunctionOnModule(
      const std::string& moduleName,
      const std::string& methodName,
      folly::dynamic args);

  // Collects JavaScript's garbage, as iOS's RCTInstance does on a memory
  // warning.
  void memoryWarning() override;

#ifdef RNGTK_DEV
  // What the automation tool's settling reads (devsupport/DrivenClient.cpp).
  //
  // Runs `task` on the main thread once JavaScript has run what was queued
  // for it: at its runtime scheduler's lowest priority, after the events and
  // the renders queued before, and after the mounts those committed; or once
  // the scheduler drops it, as it drops every task queued when one throws,
  // or as the instance goes, after which JavaScript runs nothing either.
  // Without an instance, never.
  void runWhenJavaScriptIdle(std::function<void()> task);
  // When the instance's next JavaScript timer fires, on the monotonic clock,
  // or nothing if none waits.
  std::optional<gint64> nextTimerFireTime() const;
#endif

 private:
  // A React instance: its JavaScript thread, the instance and its scheduler,
  // which go together.
  struct Instance;

  // Runs the app's script in the instance: Metro's, with the bundle file as
  // the fallback, in place of any download in progress, then calls
  // `onLoaded_`.
  void loadScript();
  void createInstance();
  // What becomes of the instance's surfaces as it detaches.
  enum class DetachedSurfaces {
    // Stopped, so that their views come off as another instance takes them.
    Stop,
    // Left running, as the app ends.
    Keep,
  };
  // Detaches the instance from the host and its views: quits its JavaScript
  // thread, without waiting for it, and destroys its scheduler. Returns what
  // is left of it, to destroy once its JavaScript has stopped.
  std::unique_ptr<Instance> detachInstance(DetachedSurfaces surfaces);
  // Runs the bundle file. Returns whether it could read it.
  bool loadBundleFile();
  // A surface's layout in the instance's direction.
  facebook::react::LayoutConstraints withDirection(
      facebook::react::LayoutConstraints layoutConstraints) const;
  facebook::react::LayoutContext withDirection(
      facebook::react::LayoutContext layoutContext) const;

  // The native modules the host provides for `instance` itself, as
  // Android's CoreReactPackage does: the script it runs, its errors, and
  // those of the dev support manager. They run on the instance's JavaScript
  // thread, and never hold the host there.
  TurboModuleManager::InstanceModules createInstanceModules(
      const Instance& instance);
  // Reports the JavaScript errors of the instance, which runs it on its
  // thread.
  facebook::react::JsErrorHandler::OnJsError jsErrorHandler() const;

  const Config config_;
  // What the load in progress calls once it ends.
  std::function<void(bool loaded)> onLoaded_;

  std::unique_ptr<Instance> instance_;
};

} // namespace rngtk
