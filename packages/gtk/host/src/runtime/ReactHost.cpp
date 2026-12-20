#include "runtime/ReactHost.h"

#include "app/FrameCallback.h"
#include "app/Windows.h"
#include "modules/DevMenuModule.h"
#include "modules/DevSettingsModule.h"
#include "modules/ExceptionsManagerModule.h"
#include "modules/I18nUtil.h"
#include "modules/SourceCodeModule.h"
#include "mounting/GtkSchedulerDelegate.h"
#include "runtime/GtkEventBeat.h"
#include "runtime/MainLoopObserver.h"
#include "runtime/MainThread.h"
#include "runtime/MessageThread.h"
#include "runtime/TextFontsCommitHook.h"
#include "runtime/TimerRegistry.h"
#include "runtime/TurboModuleManager.h"

#include <React/JSBigString.h>
#include <ReactCommon/TurboModuleBinding.h>
#include <glog/logging.h>
#include <jserrorhandler/JsErrorHandler.h>
#include <logger/react_native_log.h>
#include <react/featureflags/ReactNativeFeatureFlags.h>
#include <react/featureflags/ReactNativeFeatureFlagsOverridesOSSStable.h>
#include <react/renderer/animationbackend/AnimationChoreographer.h>
#include <react/renderer/animations/LayoutAnimationDriver.h>
#include <react/renderer/componentregistry/native/NativeComponentRegistryBinding.h>
#include <react/renderer/components/root/RootShadowNode.h>
#include <react/renderer/runtimescheduler/RuntimeScheduler.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <react/renderer/scheduler/SurfaceManager.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/runtime/JSRuntimeBindings.h>
#include <react/runtime/ReactInstance.h>
#include <react/runtime/TimerManager.h>
#include <react/runtime/hermes/HermesInstance.h>

#include <gtk/gtk.h>

#include <chrono>
#include <memory>
#include <utility>

namespace rngtk {

using namespace facebook::react;

namespace {

// React Native's stable flags, which Android and iOS set too, with what
// differs on gtk.
class FeatureFlags : public ReactNativeFeatureFlagsOverridesOSSStable {
 public:
  // Pressable's onHoverIn and onHoverOut then use pointer events, which the
  // host sends. Otherwise they use mouse events, which only some
  // out-of-tree platforms add to React Native's core.
  bool shouldPressibilityUseW3CPointerEventsForHover() override {
    return true;
  }

  // Views then take onKeyDown and onKeyUp, which the host sends, as Android
  // does with this flag.
  bool enableKeyEvents() override {
    return true;
  }

  // ref.focus() and ref.blur() then send every view the focus and blur
  // commands, which the host takes, rather than doing nothing on views
  // other than a TextInput.
  bool enableImperativeFocus() override {
    return true;
  }

  // Views' configs are their components' static ones, which JavaScript has,
  // rather than ones the host would describe.
  bool useNativeViewConfigsInBridgelessMode() override {
    return false;
  }
};

// Runs the frames of React Native's shared animation backend, which drives
// Animated's native driver, as iOS's RCTAnimationChoreographer does: on each
// frame of the active window while an animation runs, and nothing otherwise.
// The backend resumes and pauses it on any thread, holding a lock its frames
// take too, so neither waits for a frame to end.
class GtkAnimationChoreographer final
    : public AnimationChoreographer,
      public std::enable_shared_from_this<GtkAnimationChoreographer> {
 public:
  explicit GtkAnimationChoreographer(std::shared_ptr<const Windows> windows)
      : frameCallback_(FrameCallback::create(std::move(windows))) {}

  void resume() override {
    frameCallback_->start(
        [weakThis = weak_from_this()](std::chrono::microseconds frameTime) {
          if (auto strongThis = weakThis.lock()) {
            strongThis->onAnimationFrame(frameTime);
          }
        });
  }
  void pause() override {
    frameCallback_->stop();
  }

 private:
  const std::shared_ptr<FrameCallback> frameCallback_;
};

// Runs LayoutAnimation's frames, as iOS's RCTScheduler and Android's
// FabricUIManager do: `tick`, the scheduler's animation tick, on each frame
// while an animation runs, and nothing otherwise. The driver says when, on
// the main thread, as it pulls a surface's transaction there.
class LayoutAnimationFrames final : public LayoutAnimationStatusDelegate {
 public:
  LayoutAnimationFrames(
      std::shared_ptr<FrameCallback> frameCallback,
      std::function<void()> tick)
      : frameCallback_(std::move(frameCallback)), tick_(std::move(tick)) {}

  void onAnimationStarted() override {
    frameCallback_->start(
        [tick = tick_](std::chrono::microseconds /*frameTime*/) { tick(); });
  }
  void onAllAnimationsComplete() override {
    frameCallback_->stop();
  }

 private:
  const std::shared_ptr<FrameCallback> frameCallback_;
  const std::function<void()> tick_;
};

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

// Destroyed on the main thread once its JavaScript thread has quit: its
// members go in reverse order, its scheduler before the runtime.
struct ReactHost::Instance {
  std::shared_ptr<MessageThread> jsThread;
  std::unique_ptr<ReactInstance> reactInstance;
  // The instance's timers, which its timer manager owns.
  TimerRegistry* timers{nullptr};
  std::unique_ptr<GtkSchedulerDelegate> schedulerDelegate;
  // LayoutAnimation's driver, which each surface's transactions go through,
  // and what runs its frames.
  std::unique_ptr<LayoutAnimationFrames> layoutAnimationFrames;
  std::shared_ptr<LayoutAnimationDriver> layoutAnimationDriver;
  // What runs the frames of the scheduler's animation backend.
  std::shared_ptr<GtkAnimationChoreographer> animationChoreographer;
  std::unique_ptr<Scheduler> scheduler;
  std::unique_ptr<SurfaceManager> surfaceManager;
  // The script it runs, Metro's bundle URL or the bundle file's URI, which
  // SourceCode reports. Set before the script loads.
  std::string sourceUrl;
  // How its surfaces lay out, which I18nManager reports.
  I18nUtil::Layout layout;
};

ReactHost::ReactHost(Config config) : config_(std::move(config)) {}

ReactHost::~ReactHost() {
  // As the app ends, its JavaScript runs no more, and what is left of the
  // instance goes with the process, surfaces and all, as Android's and iOS's
  // do when the system ends an app in the background: destroying it would
  // wait for JavaScript, or race the process's exit, and stopping its
  // surfaces, with their JavaScript stopped, would only run React Native's
  // leak checker, ahead of the unmounts it checks for.
  if (instance_) {
    detachInstance(DetachedSurfaces::Keep).release();
  }
}

void ReactHost::load(std::function<void(bool loaded)> onLoaded) {
  if (!instance_) {
    createInstance();
  }
  onLoaded_ = std::move(onLoaded);
  loadScript();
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
  g_autofree gchar* canonical = g_canonicalize_filename(path.c_str(), nullptr);
  g_autofree gchar* uri = g_filename_to_uri(canonical, nullptr, nullptr);
  instance_->sourceUrl = uri != nullptr ? uri : "";
  instance_->reactInstance->loadScript(std::move(script), path);
  return true;
}

void ReactHost::loadScript() {
  config_.devSupport->downloadScript(
      [weakThis =
           weak_from_this()](std::optional<DevSupportManager::Script> script) {
        auto strongThis = weakThis.lock();
        if (!strongThis) {
          return;
        }
        auto onLoaded = std::exchange(strongThis->onLoaded_, nullptr);
        if (!script) {
          onLoaded(strongThis->loadBundleFile());
          return;
        }
        auto& instance = *strongThis->instance_;
        instance.sourceUrl = std::move(script->url);
        auto& reactInstance = *instance.reactInstance;
        reactInstance.loadScript(
            std::make_unique<JSBigStdString>(std::move(script->source)),
            instance.sourceUrl);
        strongThis->config_.devSupport->onScriptLoaded(reactInstance);
        onLoaded(true);
      });
}

void ReactHost::reload() {
  if (!instance_) {
    return;
  }
  // The new instance runs the surfaces that were running, which wait for its
  // script.
  const auto& surfaceManager = *instance_->surfaceManager;
  std::vector<SurfaceManager::SurfaceProps> surfaces;
  for (const auto surfaceId : surfaceManager.getRunningSurfaces()) {
    if (auto props = surfaceManager.getSurfaceProps(surfaceId)) {
      surfaces.push_back(std::move(*props));
    }
  }
  auto replaced = detachInstance(DetachedSurfaces::Stop);
  createInstance();
  for (const auto& surface : surfaces) {
    startSurface(
        surface.surfaceId,
        surface.moduleName,
        surface.props,
        surface.layoutConstraints,
        surface.layoutContext);
  }
  // Its JavaScript stops on a thread that nothing waits for, as JavaScript
  // that never returns, which a reload may be for, keeps it waiting. Then the
  // instance goes on the main thread, which its scheduler's event beats
  // observe, as Android destroys its scheduler once its JavaScript thread
  // has quit: until then, what JavaScript renders still calls the scheduler,
  // its surfaces stopped or not.
  g_thread_unref(g_thread_new(
      "rngtk-teardown",
      [](gpointer data) -> gpointer {
        auto* instance = static_cast<Instance*>(data);
        instance->jsThread->quitSynchronous();
        runOnMainThread([instance] { delete instance; });
        return nullptr;
      },
      replaced.release()));
  // A load the reload interrupts, such as the app's first, ends with the
  // reload's.
  if (!onLoaded_) {
    onLoaded_ = [](bool loaded) {
      if (!loaded) {
        LOG(ERROR) << "Could not reload the app";
      }
    };
  }
  loadScript();
}

void ReactHost::createInstance() {
  instance_ = std::make_unique<Instance>();
  auto& instance = *instance_;
  instance.jsThread = std::make_shared<MessageThread>("JavaScript");
  auto timerRegistry = std::make_unique<TimerRegistry>();
  auto* timers = timerRegistry.get();
  instance.timers = timers;
  auto timerManager = std::make_shared<TimerManager>(std::move(timerRegistry));
  timers->setTimerManager(timerManager);
  instance.reactInstance = std::make_unique<ReactInstance>(
      HermesInstance::createJSRuntime(
          nullptr, instance.jsThread, /*allocInOldGenBeforeTTI=*/false),
      instance.jsThread,
      timerManager,
      jsErrorHandler(),
      config_.devSupport->inspectorTarget());
  auto& reactInstance = *instance.reactInstance;
  timerManager->setRuntimeExecutor(reactInstance.getBufferedRuntimeExecutor());
  // The host's, with the instance's runtime scheduler, which its scheduler
  // finds there: one for each instance, as on Android.
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->update(*config_.contextContainer);
  contextContainer->insert(
      RuntimeSchedulerKey,
      std::weak_ptr<RuntimeScheduler>(reactInstance.getRuntimeScheduler()));
  // Left to right or right to left, as the app's settings say as it starts,
  // as Android decides it as a surface starts. GTK's own widgets, such as
  // dialogs and menus, take the same direction, which the views give the
  // widgets in them.
  instance.layout =
      config_.contextContainer
          ->at<std::shared_ptr<I18nUtil>>(I18nUtil::kContextContainerKey)
          ->layout();
  contextContainer->insert(
      I18nUtil::Layout::kContextContainerKey, instance.layout);
  gtk_widget_set_default_direction(
      instance.layout.isRTL ? GTK_TEXT_DIR_RTL : GTK_TEXT_DIR_LTR);

  SchedulerToolbox toolbox;
  toolbox.contextContainer = contextContainer;
  toolbox.runtimeExecutor = reactInstance.getBufferedRuntimeExecutor();
  toolbox.bridgelessBindingsExecutor =
      reactInstance.getUnbufferedRuntimeExecutor();
  toolbox.componentRegistryFactory =
      config_.mountingManager->getComponentRegistryFactory();
  // Text follows the desktop's fonts as they change.
  if (auto fontsSource =
          config_.contextContainer
              ->find<std::shared_ptr<const TextFontsSource>>(TextFontsKey)) {
    toolbox.commitHooks.push_back(
        std::make_shared<TextFontsCommitHook>(*fontsSource));
  }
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
  const auto windows =
      config_.contextContainer->at<std::shared_ptr<const Windows>>(
          Windows::kContextContainerKey);
  // Animated's native driver, as Android and iOS run it: the scheduler's
  // shared animation backend, on the active window's frames.
  instance.animationChoreographer =
      std::make_shared<GtkAnimationChoreographer>(windows);
  toolbox.animationChoreographer = instance.animationChoreographer;
  // LayoutAnimation, as Android and iOS run it: React Native's driver
  // animates what the next commit changes, on the active window's frames.
  instance.layoutAnimationFrames = std::make_unique<LayoutAnimationFrames>(
      FrameCallback::create(windows),
      [&instance] { instance.scheduler->animationTick(); });
  instance.layoutAnimationDriver = std::make_shared<LayoutAnimationDriver>(
      toolbox.runtimeExecutor,
      contextContainer,
      instance.layoutAnimationFrames.get());
  instance.scheduler = std::make_unique<Scheduler>(
      toolbox,
      instance.layoutAnimationDriver.get(),
      instance.schedulerDelegate.get());
  instance.surfaceManager =
      std::make_unique<SurfaceManager>(*instance.scheduler);
  // The mounting manager runs these on the main thread, and this host
  // detaches the scheduler there.
  config_.mountingManager->setSchedulerTaskExecutor(
      [scheduler = instance.scheduler.get()](
          GtkMountingManager::SchedulerTask&& task) { task(*scheduler); });

  auto turboModuleManager = std::make_shared<TurboModuleManager>(
      reactInstance.createJSCallInvoker(),
      contextContainer,
      config_.packages,
      createInstanceModules(instance));
  reactInstance.initializeRuntime(
      {},
      [weakMountingManager = std::weak_ptr(config_.mountingManager),
       turboModuleManager =
           std::move(turboModuleManager)](facebook::jsi::Runtime& runtime) {
        bindNativeLogger(runtime, logJavaScript);
        bindHasComponentProvider(
            runtime, [weakMountingManager](const std::string& name) {
              auto mountingManager = weakMountingManager.lock();
              return mountingManager && mountingManager->hasComponent(name);
            });
        TurboModuleBinding::install(
            runtime,
            [turboModuleManager](
                facebook::jsi::Runtime& /*runtime*/,
                const std::string& name) -> std::shared_ptr<TurboModule> {
              // Null is an answer: JavaScript asks for optional modules too,
              // and says when one it needs is missing.
              return turboModuleManager->getTurboModule(name);
            });
      });
}

#ifdef RNGTK_DEV
void ReactHost::runWhenJavaScriptIdle(std::function<void()> task) {
  if (!instance_) {
    return;
  }
  // Runs the task once, when the scheduler runs it, or when it drops it,
  // which destroys what the scheduled task holds.
  struct Once {
    std::function<void()> task;
    void run() {
      if (task) {
        runOnMainThread(std::exchange(task, nullptr));
      }
    }
    ~Once() {
      run();
    }
  };
  auto once = std::make_shared<Once>(std::move(task));
  instance_->reactInstance->getRuntimeScheduler()->scheduleTask(
      SchedulerPriority::IdlePriority,
      [once = std::move(once)](facebook::jsi::Runtime& /*runtime*/) {
        once->run();
      });
}

std::optional<gint64> ReactHost::nextTimerFireTime() const {
  if (!instance_) {
    return std::nullopt;
  }
  return instance_->timers->nextFireTime();
}
#endif

std::unique_ptr<ReactHost::Instance> ReactHost::detachInstance(
    DetachedSurfaces surfaces) {
  // Unregistering queues the debugger's cleanup on the JavaScript thread,
  // which quitting drops there, as Android unregisters before it quits.
  if (config_.devSupport->inspectorTarget() != nullptr) {
    instance_->reactInstance->unregisterFromInspector();
  }
  config_.devSupport->onInstanceDetached();
  instance_->jsThread->quit();
  if (surfaces == DetachedSurfaces::Stop) {
    instance_->surfaceManager->stopAllSurfaces();
  }
  config_.mountingManager->setSchedulerTaskExecutor(nullptr);
  // Its animations' frames end before its scheduler goes.
  instance_->layoutAnimationDriver->setLayoutAnimationStatusDelegate(nullptr);
  instance_->layoutAnimationFrames->onAllAnimationsComplete();
  instance_->animationChoreographer->pause();
  // What JavaScript still renders, until its thread stops, mounts nothing.
  instance_->schedulerDelegate->detach();
  return std::move(instance_);
}

TurboModuleManager::InstanceModules ReactHost::createInstanceModules(
    const Instance& instance) {
  // The instance outlives its runtime, which asks for these.
  return [instance = &instance,
          devModules = config_.devSupport->onInstanceCreated(),
          onJsError = jsErrorHandler()](
             const std::string& name,
             const ReactContext& context) -> std::shared_ptr<TurboModule> {
    if (auto module = devModules(name, context)) {
      return module;
    }
    const auto& jsInvoker = context.jsInvoker();
    if (name == SourceCodeModule::kModuleName) {
      return std::make_shared<SourceCodeModule>(jsInvoker, instance->sourceUrl);
    }
    if (name == ExceptionsManagerModule::kModuleName) {
      return std::make_shared<ExceptionsManagerModule>(jsInvoker, onJsError);
    }
    // In release builds, DevSettings and DevMenu do nothing, but JavaScript
    // still requires them.
    if (name == DevSettingsModule::kModuleName) {
      return std::make_shared<DevSettingsModule>(jsInvoker);
    }
    if (name == DevMenuModule::kModuleName) {
      return std::make_shared<DevMenuModule>(jsInvoker);
    }
    return nullptr;
  };
}

JsErrorHandler::OnJsError ReactHost::jsErrorHandler() const {
  return [devSupport = config_.devSupport](
             facebook::jsi::Runtime& /*runtime*/,
             const JsErrorHandler::ProcessedError& error) {
    devSupport->handleJsError(error);
  };
}

void ReactHost::startSurface(
    SurfaceId surfaceId,
    const std::string& moduleName,
    const folly::dynamic& initialProps,
    const LayoutConstraints& layoutConstraints,
    const LayoutContext& layoutContext) {
  instance_->surfaceManager->startSurface(
      surfaceId,
      moduleName,
      initialProps,
      withDirection(layoutConstraints),
      withDirection(layoutContext));
  // Its transactions go through LayoutAnimation's driver, as Android's
  // FabricUIManagerBinding sets it once the surface has started. Nothing
  // pulls them in between: they mount on this thread.
  instance_->surfaceManager->findMountingCoordinator(surfaceId)
      ->setMountingOverrideDelegate(instance_->layoutAnimationDriver);
}

void ReactHost::setSurfaceConstraints(
    SurfaceId surfaceId,
    const LayoutConstraints& layoutConstraints,
    const LayoutContext& layoutContext) {
  instance_->surfaceManager->constraintSurfaceLayout(
      surfaceId,
      withDirection(layoutConstraints),
      withDirection(layoutContext));
}

LayoutConstraints ReactHost::withDirection(
    LayoutConstraints layoutConstraints) const {
  layoutConstraints.layoutDirection = instance_->layout.isRTL
      ? LayoutDirection::RightToLeft
      : LayoutDirection::LeftToRight;
  return layoutConstraints;
}

LayoutContext ReactHost::withDirection(LayoutContext layoutContext) const {
  layoutContext.swapLeftAndRightInRTL =
      instance_->layout.doLeftAndRightSwapInRTL;
  return layoutContext;
}

void ReactHost::stopSurface(SurfaceId surfaceId) {
  instance_->surfaceManager->stopSurface(surfaceId);
}

void ReactHost::remeasureSurface(SurfaceId surfaceId) {
  if (!instance_) {
    return;
  }
  // The tree as it is, which TextFontsCommitHook lays out again with the
  // fonts there are now.
  instance_->scheduler->getUIManager()->getShadowTreeRegistry().visit(
      surfaceId, [](const ShadowTree& shadowTree) {
        shadowTree.commit(
            [](const RootShadowNode& oldRootShadowNode) {
              return std::make_shared<RootShadowNode>(
                  oldRootShadowNode, ShadowNodeFragment{});
            },
            {});
      });
}

bool ReactHost::isSurfaceRunning(SurfaceId surfaceId) const {
  // None runs before the host loads the app.
  return instance_ && instance_->surfaceManager->isSurfaceRunning(surfaceId);
}

std::shared_ptr<CallInvoker> ReactHost::jsInvoker() const {
  return instance_ ? instance_->reactInstance->createJSCallInvoker() : nullptr;
}

void ReactHost::callFunctionOnModule(
    const std::string& moduleName,
    const std::string& methodName,
    folly::dynamic args) {
  if (instance_) {
    instance_->reactInstance->callFunctionOnModule(
        moduleName, methodName, std::move(args));
  }
}

void ReactHost::memoryWarning() {
  // The level iOS gives, Android's TRIM_MEMORY_RUNNING_CRITICAL.
  constexpr int kRunningCritical = 15;
  if (instance_) {
    instance_->reactInstance->handleMemoryPressureJs(kRunningCritical);
  }
}

} // namespace rngtk
