#include "ReactHost.h"

#include "GtkEventBeat.h"
#include "MainLoopObserver.h"
#include "MainThread.h"
#include "MessageThread.h"
#include "TimerRegistry.h"
#ifdef RNGTK_DEV
#include "devsupport/DevLoadingViewModule.h"
#include "devsupport/DevServerHelper.h"
#include "devsupport/LogBoxModule.h"
#include "devsupport/LogBoxSurface.h"
#include "devsupport/ReactHostInspectorTarget.h"
#endif
#include "modules/DevSettingsModule.h"
#include "modules/ExceptionsManagerModule.h"
#include "modules/SourceCodeModule.h"
#include "mounting/GtkSchedulerDelegate.h"

#include <React/FeatureFlags.h>
#include <ReactCommon/TurboModuleBinding.h>
#include <cxxreact/JSBigString.h>
#include <glog/logging.h>
#include <jserrorhandler/JsErrorHandler.h>
#include <logger/react_native_log.h>
#include <react/nativemodule/defaults/DefaultTurboModules.h>
#include <react/renderer/componentregistry/native/NativeComponentRegistryBinding.h>
#include <react/renderer/runtimescheduler/RuntimeScheduler.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <react/renderer/scheduler/SurfaceManager.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/runtime/JSRuntimeBindings.h>
#include <react/runtime/ReactInstance.h>
#include <react/runtime/TimerManager.h>
#include <react/runtime/hermes/HermesInstance.h>

#include <gtk/gtk.h>

namespace rngtk {

using namespace facebook::react;

namespace {

class FeatureFlags : public ReactNativeFeatureFlagsDefaults {
 public:
  // Pressable's onHoverIn and onHoverOut then use pointer events, which the
  // host sends. Otherwise they use mouse events, which only some
  // out-of-tree platforms add to React Native's core.
  bool shouldPressibilityUseW3CPointerEventsForHover() override {
    return true;
  }

  // Animations with the native driver then use React Native's C++ Animated
  // module, which the host provides, rather than Android's or iOS's.
  bool cxxNativeAnimatedEnabled() override {
    return true;
  }

  // React's commits then go to the shadow trees, and no branch of them waits
  // for the scheduler delegate to merge it.
  bool enableFabricCommitBranching() override {
    return false;
  }
};

// The family of GTK's interface font, for text that sets no fontFamily.
std::string interfaceFontFamily() {
  gchar* fontName = nullptr;
  g_object_get(gtk_settings_get_default(), "gtk-font-name", &fontName, nullptr);
  PangoFontDescription* description =
      pango_font_description_from_string(fontName != nullptr ? fontName : "");
  const char* family = pango_font_description_get_family(description);
  std::string result = family != nullptr ? family : "Sans";
  pango_font_description_free(description);
  g_free(fontName);
  return result;
}

// Logs JavaScript's errors. A fatal one ends a release build, as Android's
// and iOS's release builds crash on it; a development build shows it in
// LogBox.
JsErrorHandler::OnJsError onJsError() {
  return [](facebook::jsi::Runtime& /*runtime*/,
            const JsErrorHandler::ProcessedError& error) {
#ifndef RNGTK_DEV
    if (error.isFatal) {
      LOG(FATAL) << "Unhandled JavaScript error: " << error;
    }
#endif
    LOG(ERROR) << error;
  };
}

// Logs what JavaScript's console prints, at its level.
void logJavaScript(const std::string& message, unsigned int level) {
  switch (level) {
    case ReactNativeLogLevelFatal:
    case ReactNativeLogLevelError:
      LOG(ERROR) << "[JavaScript]: " << message;
      break;
    case ReactNativeLogLevelWarning:
      LOG(WARNING) << "[JavaScript]: " << message;
      break;
    default:
      LOG(INFO) << "[JavaScript]: " << message;
  }
}

} // namespace

void overrideFeatureFlags() {
  ReactNativeFeatureFlags::override(std::make_unique<FeatureFlags>());
}

std::shared_ptr<const ContextContainer> createContextContainer(
    const std::shared_ptr<ImageLoader>& imageLoader,
    const std::shared_ptr<const WindowState>& windowState) {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());
  contextContainer->insert(
      GtkImageLoaderKey, std::shared_ptr<GtkImageLoader>(imageLoader));
  contextContainer->insert(WindowState::kContextContainerKey, windowState);
  return contextContainer;
}

struct ReactHost::Instance {
  std::shared_ptr<MessageThread> jsThread;
  std::unique_ptr<ReactInstance> reactInstance;
  std::unique_ptr<GtkSchedulerDelegate> schedulerDelegate;
  std::unique_ptr<Scheduler> scheduler;
  std::unique_ptr<SurfaceManager> surfaceManager;
  // The script it runs, Metro's bundle URL or the bundle file's URI, which
  // SourceCode reports. Set before the script loads.
  std::string sourceUrl;
#ifdef RNGTK_DEV
  std::shared_ptr<LogBoxSurface> logBox;
#endif

  // Waits for its JavaScript to stop, then destroys what ran it. Detached
  // first, and off the main thread, which never waits for JavaScript.
  ~Instance() {
    jsThread->quitSynchronous();
    reactInstance.reset();
  }
};

ReactHost::ReactHost(Config config) : config_(std::move(config)) {
#ifdef RNGTK_DEV
  if (const auto& devServer = config_.options.devServer) {
    devServerHelper_ = std::make_unique<DevServerHelper>(
        *devServer,
        config_.options.appName,
        g_get_host_name(),
        config_.options.entry);
  }
#endif
}

ReactHost::~ReactHost() {
  // As the app ends, its JavaScript runs no more, and what is left of the
  // instance goes with the process, as iOS's does when its app terminates:
  // destroying it would wait for JavaScript, or race the process's exit.
  if (instance_) {
    detachInstance().release();
  }
}

void ReactHost::load(std::function<void(bool loaded)> onLoaded) {
#ifdef RNGTK_DEV
  startDevSupport();
#endif
  if (!instance_) {
    createInstance();
  }
#ifdef RNGTK_DEV
  if (devServerHelper_) {
    onLoaded_ = std::move(onLoaded);
    loadFromDevServer();
    return;
  }
#endif
  onLoaded(loadBundleFile());
}

bool ReactHost::loadBundleFile() {
  const auto& path = config_.options.bundlePath;
  if (path.empty() || !g_file_test(path.c_str(), G_FILE_TEST_IS_REGULAR)) {
    return false;
  }
  std::unique_ptr<const JSBigFileString> script;
  try {
    script = JSBigFileString::fromPath(path);
  } catch (const std::exception& error) {
    LOG(ERROR) << error.what();
    return false;
  }
  // React Native finds the bundle's assets next to the URI SourceCode
  // reports.
  gchar* canonical = g_canonicalize_filename(path.c_str(), nullptr);
  gchar* uri = g_filename_to_uri(canonical, nullptr, nullptr);
  instance_->sourceUrl = uri != nullptr ? uri : "";
  g_free(uri);
  g_free(canonical);
  instance_->reactInstance->loadScript(std::move(script), path);
  return true;
}

#ifdef RNGTK_DEV
void ReactHost::startDevSupport() {
  if (!devServerHelper_ || inspectorTarget_) {
    return;
  }
  const auto reload = [weakThis = weak_from_this()] {
    ReactHost::reload(weakThis);
  };
  // DevTools connects to it through Metro.
  inspectorTarget_ = std::make_unique<ReactHostInspectorTarget>(
      config_.options.appName, config_.title, config_.devUI, reload);
  devServerHelper_->openPackagerConnection(reload);
  devServerHelper_->openInspectorConnection();
}

void ReactHost::loadFromDevServer() {
  if (config_.devUI) {
    config_.devUI->showDownloadBundleProgress();
  }
  devServerHelper_->downloadBundle(
      [weakThis = weak_from_this()](std::optional<std::string> script) {
        auto strongThis = weakThis.lock();
        if (!strongThis) {
          return;
        }
        if (strongThis->config_.devUI) {
          strongThis->config_.devUI->hideDownloadBundleProgress();
        }
        auto onLoaded = std::exchange(strongThis->onLoaded_, nullptr);
        if (!script) {
          onLoaded(strongThis->loadBundleFile());
          return;
        }
        auto& instance = *strongThis->instance_;
        instance.sourceUrl = strongThis->devServerHelper_->bundleUrl();
        auto& reactInstance = *instance.reactInstance;
        reactInstance.loadScript(
            std::make_unique<JSBigStdString>(std::move(*script)),
            instance.sourceUrl);
        reactInstance.callFunctionOnModule(
            "HMRClient",
            "setup",
            strongThis->devServerHelper_->hmrClientSetupArguments());
        onLoaded(true);
      });
}

void ReactHost::reload(const std::weak_ptr<ReactHost>& host) {
  runOnMainThread([weakThis = host] {
    auto strongThis = weakThis.lock();
    if (!strongThis || !strongThis->devServerHelper_ ||
        !strongThis->instance_) {
      return;
    }
    // LogBox goes with the instance that showed it, as Android's goes with
    // its module; the new instance shows its own.
    strongThis->instance_->logBox->close();
    // The new instance runs the surfaces that were running, which wait for
    // its script.
    const auto& surfaceManager = *strongThis->instance_->surfaceManager;
    std::vector<SurfaceManager::SurfaceProps> surfaces;
    for (const auto surfaceId : surfaceManager.getRunningSurfaces()) {
      if (auto props = surfaceManager.getSurfaceProps(surfaceId)) {
        surfaces.push_back(std::move(*props));
      }
    }
    auto replaced = strongThis->detachInstance();
    strongThis->createInstance();
    for (const auto& surface : surfaces) {
      strongThis->instance_->surfaceManager->startSurface(
          surface.surfaceId,
          surface.moduleName,
          surface.props,
          surface.layoutConstraints,
          surface.layoutContext);
    }
    // On a thread that nothing waits for: JavaScript that never returns, as
    // a reload may be for, keeps it waiting.
    g_thread_unref(g_thread_new(
        "rngtk-teardown",
        [](gpointer instance) -> gpointer {
          delete static_cast<Instance*>(instance);
          return nullptr;
        },
        replaced.release()));
    // A load the reload interrupts, such as the app's first, ends with the
    // reload's.
    if (!strongThis->onLoaded_) {
      strongThis->onLoaded_ = [](bool loaded) {
        if (!loaded) {
          LOG(ERROR) << "Could not reload the app from Metro";
        }
      };
    }
    strongThis->loadFromDevServer();
  });
}
#endif

void ReactHost::createInstance() {
  instance_ = std::make_unique<Instance>();
  auto& instance = *instance_;
  instance.jsThread = std::make_shared<MessageThread>("JavaScript");
#ifdef RNGTK_DEV
  instance.logBox =
      std::make_shared<LogBoxSurface>(config_.showLogBox, config_.hideLogBox);
#endif
  auto timerRegistry = std::make_unique<TimerRegistry>();
  auto* timers = timerRegistry.get();
  auto timerManager = std::make_shared<TimerManager>(std::move(timerRegistry));
  timers->setTimerManager(timerManager);
  jsinspector_modern::HostTarget* inspectorTarget = nullptr;
#ifdef RNGTK_DEV
  if (inspectorTarget_) {
    inspectorTarget = inspectorTarget_->target();
  }
#endif
  instance.reactInstance = std::make_unique<ReactInstance>(
      HermesInstance::createJSRuntime(
          nullptr, instance.jsThread, /*allocInOldGenBeforeTTI=*/false),
      instance.jsThread,
      timerManager,
      onJsError(),
      inspectorTarget);
  auto& reactInstance = *instance.reactInstance;
  timerManager->setRuntimeExecutor(reactInstance.getBufferedRuntimeExecutor());
  // The host's, with the instance's runtime scheduler, which its scheduler
  // finds there: one for each instance, as on Android.
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->update(*config_.contextContainer);
  contextContainer->insert(
      RuntimeSchedulerKey,
      std::weak_ptr<RuntimeScheduler>(reactInstance.getRuntimeScheduler()));

  SchedulerToolbox toolbox;
  toolbox.contextContainer = contextContainer;
  toolbox.runtimeExecutor = reactInstance.getBufferedRuntimeExecutor();
  toolbox.bridgelessBindingsExecutor =
      reactInstance.getUnbufferedRuntimeExecutor();
  toolbox.componentRegistryFactory =
      config_.mountingManager->getComponentRegistryFactory();
  // Events reach JavaScript on each main loop iteration, as iOS's do on
  // each run loop iteration.
  toolbox.eventBeatFactory = [runtimeScheduler =
                                  reactInstance.getRuntimeScheduler()](
                                 std::shared_ptr<EventBeat::OwnerBox> ownerBox)
      -> std::unique_ptr<EventBeat> {
    auto observer = std::make_unique<const MainLoopObserver>(
        RunLoopObserver::Activity::BeforeWaiting, ownerBox->owner);
    return std::make_unique<GtkEventBeat>(
        std::move(ownerBox), std::move(observer), *runtimeScheduler);
  };
  instance.schedulerDelegate =
      std::make_unique<GtkSchedulerDelegate>(config_.mountingManager);
  instance.scheduler = std::make_unique<Scheduler>(
      toolbox, nullptr, instance.schedulerDelegate.get());
  instance.surfaceManager =
      std::make_unique<SurfaceManager>(*instance.scheduler);
  // The mounting manager runs these on the main thread, and this host
  // detaches the scheduler there.
  config_.mountingManager->setSchedulerTaskExecutor(
      [scheduler = instance.scheduler.get()](
          GtkMountingManager::SchedulerTask&& task) { task(*scheduler); });

  auto modules = config_.modules();
  auto instanceModules = createInstanceModuleProviders(instance);
  modules.insert(modules.end(), instanceModules.begin(), instanceModules.end());
  auto jsInvoker = reactInstance.createJSCallInvoker();
  reactInstance.initializeRuntime(
      {},
      [weakMountingManager = std::weak_ptr(config_.mountingManager),
       modules = std::move(modules),
       jsInvoker](facebook::jsi::Runtime& runtime) {
        bindNativeLogger(runtime, logJavaScript);
        bindHasComponentProvider(
            runtime, [weakMountingManager](const std::string& name) {
              auto mountingManager = weakMountingManager.lock();
              return mountingManager && mountingManager->hasComponent(name);
            });
        TurboModuleBinding::install(
            runtime,
            [modules, jsInvoker](
                facebook::jsi::Runtime& /*runtime*/,
                const std::string& name) -> std::shared_ptr<TurboModule> {
              for (const auto& provider : modules) {
                if (auto module = provider(name, jsInvoker)) {
                  return module;
                }
              }
              if (auto module =
                      DefaultTurboModules::getTurboModule(name, jsInvoker)) {
                return module;
              }
              LOG(WARNING) << "No native module " << name;
              return nullptr;
            });
      });
}

std::unique_ptr<ReactHost::Instance> ReactHost::detachInstance() {
  // Unregistering queues the debugger's cleanup on the JavaScript thread,
  // which quitting drops there, as Android unregisters before it quits.
#ifdef RNGTK_DEV
  if (inspectorTarget_) {
    instance_->reactInstance->unregisterFromInspector();
  }
#endif
  instance_->jsThread->quit();
  instance_->surfaceManager->stopAllSurfaces();
  config_.mountingManager->setSchedulerTaskExecutor(nullptr);
  // On the main thread, which its event beat observes, as iOS's surface
  // presenter destroys its scheduler. Its surfaces stopped, the JavaScript
  // still running can no longer reach it.
  instance_->surfaceManager.reset();
  instance_->scheduler.reset();
  instance_->schedulerDelegate.reset();
  return std::move(instance_);
}

TurboModuleProviders ReactHost::createInstanceModuleProviders(
    const Instance& instance) {
  TurboModuleProviders providers;
#ifdef RNGTK_DEV
  if (devServerHelper_) {
    providers.emplace_back(
        [weakThis = weak_from_this()](
            const std::string& name,
            const std::shared_ptr<CallInvoker>& jsInvoker)
            -> std::shared_ptr<TurboModule> {
          if (name != DevSettingsModule::kModuleName) {
            return nullptr;
          }
          return std::make_shared<DevSettingsModule>(
              jsInvoker,
              [weakThis] { ReactHost::reload(weakThis); },
              [weakThis] {
                runOnMainThread([weakThis] {
                  if (auto strongThis = weakThis.lock()) {
                    strongThis->devServerHelper_->openDebugger();
                  }
                });
              });
        });
  }
  providers.emplace_back(
      [devUI = config_.devUI, logBox = instance.logBox](
          const std::string& name,
          const std::shared_ptr<CallInvoker>& jsInvoker)
          -> std::shared_ptr<TurboModule> {
        if (name == DevLoadingViewModule::kModuleName && devUI) {
          return std::make_shared<DevLoadingViewModule>(jsInvoker, devUI);
        }
        if (name == LogBoxModule::kModuleName) {
          return std::make_shared<LogBoxModule>(jsInvoker, logBox);
        }
        return nullptr;
      });
#endif
  // The instance outlives its runtime, which asks this.
  providers.emplace_back(
      [instance = &instance](
          const std::string& name,
          const std::shared_ptr<CallInvoker>& jsInvoker)
          -> std::shared_ptr<TurboModule> {
        if (name == SourceCodeModule::kModuleName) {
          return std::make_shared<SourceCodeModule>(
              jsInvoker, instance->sourceUrl);
        }
        if (name == ExceptionsManagerModule::kModuleName) {
          return std::make_shared<ExceptionsManagerModule>(
              jsInvoker, onJsError());
        }
        // Without Metro, as in release builds, DevSettings does nothing, but
        // JavaScript still requires it.
        if (name == DevSettingsModule::kModuleName) {
          return std::make_shared<DevSettingsModule>(jsInvoker);
        }
        return nullptr;
      });
  return providers;
}

void ReactHost::startSurface(
    SurfaceId surfaceId,
    const std::string& moduleName,
    const LayoutConstraints& layoutConstraints,
    const LayoutContext& layoutContext) {
  instance_->surfaceManager->startSurface(
      surfaceId,
      moduleName,
      folly::dynamic::object(),
      layoutConstraints,
      layoutContext);
}

void ReactHost::setSurfaceConstraints(
    SurfaceId surfaceId,
    const LayoutConstraints& layoutConstraints,
    const LayoutContext& layoutContext) {
  instance_->surfaceManager->constraintSurfaceLayout(
      surfaceId, layoutConstraints, layoutContext);
}

void ReactHost::stopSurface(SurfaceId surfaceId) {
  instance_->surfaceManager->stopSurface(surfaceId);
}

bool ReactHost::isSurfaceRunning(SurfaceId surfaceId) const {
  return instance_->surfaceManager->isSurfaceRunning(surfaceId);
}

std::unordered_set<SurfaceId> ReactHost::runningSurfaces() const {
  return instance_->surfaceManager->getRunningSurfaces();
}

} // namespace rngtk
