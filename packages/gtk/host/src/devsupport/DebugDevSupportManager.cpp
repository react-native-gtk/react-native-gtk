#include "devsupport/DevSupportManager.h"

#include "app/AppWindow.h"
#include "devsupport/DevLoadingViewModule.h"
#include "devsupport/DevMenu.h"
#include "devsupport/DevServerHelper.h"
#include "devsupport/DevUI.h"
#include "devsupport/DrivenClient.h"
#include "devsupport/LogBoxModule.h"
#include "devsupport/LogBoxSurface.h"
#include "devsupport/ReactHostInspectorTarget.h"
#include "images/ImageLoader.h"
#include "modules/DevMenuModule.h"
#include "modules/DevSettingsModule.h"
#include "modules/DeviceEvents.h"
#include "network/HttpRequest.h"
#include "runtime/MainThread.h"
#include "runtime/ReactHost.h"
#include "runtime/ReactSurface.h"

#include <glog/logging.h>
#include <react/runtime/ReactInstance.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// LogBox's surface, apart from the app's. React Native's root tags end in 1,
// apart from its views' tags.
constexpr SurfaceId kLogBoxSurfaceId = 11;

// What development builds do while developing, as Android's
// BridgelessDevSupportManager: while the app runs from Metro, loading it
// from there, Metro's reloads, Fast Refresh and React Native DevTools, as
// Android's DevServerHelper connects them; in any case LogBox, in a surface
// of its own over the app's, the dev UI's banners, both in the active
// window, and the development aids.
class DebugDevSupportManager final
    : public DevSupportManager,
      public Windows::Observer,
      public std::enable_shared_from_this<DebugDevSupportManager> {
 public:
  explicit DebugDevSupportManager(Params params)
      : options_(std::move(params.options)),
        title_(std::move(params.title)),
        windows_(params.windows),
        logBoxSurface_(
            ReactSurface::create(
                kLogBoxSurfaceId,
                "LogBox",
                folly::dynamic::object(),
                params.mountingManager,
                params.windows,
                std::move(params.desktopSettings))),
        devUI_(DevUI::create(devServerAddress().value_or("Metro"))),
        devMenu_(std::make_unique<DevMenu>([this] { return devMenuItems(); })),
        // Before the window shows, which the automation tool's compositor then
        // knows will say when it is ready.
        driven_(std::make_unique<DrivenClient>(drivenProbes(params))) {
    gtk_widget_set_visible(logBoxSurface_->view(), FALSE);
    overlays_.emplace_back(GTK_WIDGET(g_object_ref(logBoxSurface_->view())));
    for (auto& widget : devUI_->widgets()) {
      overlays_.push_back(std::move(widget));
    }
    if (const auto& devServer = options_.devServer) {
      devServerHelper_ = std::make_unique<DevServerHelper>(
          *devServer, options_.appName, g_get_host_name(), options_.entry);
    }
  }

  std::optional<std::string> devServerAddress() const override {
    const auto& devServer = options_.devServer;
    if (!devServer) {
      return std::nullopt;
    }
    return devServer->host + ":" + std::to_string(devServer->port);
  }

  void attach(const std::shared_ptr<ReactHost>& host) override {
    host_ = host;
    logBoxSurface_->attach(host);
    if (!devServerHelper_) {
      return;
    }
    // DevTools connects to it through Metro.
    inspectorTarget_ = std::make_unique<ReactHostInspectorTarget>(
        options_.appName, title_, devUI_, windows_, reloader());
    devServerHelper_->openPackagerConnection(
        {.onReload = reloader(),
         .onDevMenu = onMainThread(&DebugDevSupportManager::showDevMenu)});
    devServerHelper_->openInspectorConnection();
  }

  jsinspector_modern::HostTarget* inspectorTarget() const override {
    return inspectorTarget_ ? inspectorTarget_->target() : nullptr;
  }

  void downloadScript(
      std::function<void(std::optional<Script> script)> done) override {
    if (!devServerHelper_) {
      done(std::nullopt);
      return;
    }
    devUI_->showDownloadBundleProgress();
    devServerHelper_->downloadBundle(
        [weakThis = weak_from_this(),
         done = std::move(done)](std::optional<std::string> source) {
          auto strongThis = weakThis.lock();
          if (!strongThis) {
            return;
          }
          strongThis->devUI_->hideDownloadBundleProgress();
          if (!source) {
            done(std::nullopt);
            return;
          }
          done(
              Script{
                  .source = std::move(*source),
                  .url = strongThis->devServerHelper_->bundleUrl()});
        });
  }

  void onScriptLoaded(ReactInstance& instance) override {
    if (devServerHelper_) {
      instance.callFunctionOnModule(
          "HMRClient",
          "setup",
          devServerHelper_->hmrClientSetupArguments(fastRefresh_));
    }
  }

  TurboModuleManager::InstanceModules onInstanceCreated() override {
    // Each instance shows its errors in a LogBox of its own, as each of
    // Android's LogBox modules does, while the surface stays.
    auto showLogBox = [weakThis = weak_from_this()] {
      if (auto strongThis = weakThis.lock()) {
        strongThis->logBoxSurface_->start();
        gtk_widget_set_visible(strongThis->logBoxSurface_->view(), TRUE);
      }
    };
    auto hideLogBox = [weakThis = weak_from_this()] {
      if (auto strongThis = weakThis.lock()) {
        gtk_widget_set_visible(strongThis->logBoxSurface_->view(), FALSE);
        strongThis->logBoxSurface_->stop();
      }
    };
    logBox_ = std::make_shared<LogBoxSurface>(
        std::move(showLogBox), std::move(hideLogBox));
    // They run on the instance's JavaScript thread, and hold nothing of the
    // host there.
    DevSettingsModule::Actions devSettings{
        .reload = reloader(),
        .toggleElementInspector =
            onMainThread(&DebugDevSupportManager::toggleElementInspector),
        .addMenuItem = onMainThread(&DebugDevSupportManager::addMenuItem)};
    DevMenuModule::Actions devMenu{
        .show = onMainThread(&DebugDevSupportManager::showDevMenu),
        .reload = reloader()};
    if (devServerHelper_) {
      devSettings.openDebugger =
          onMainThread(&DebugDevSupportManager::openDebugger);
      devSettings.setHotLoadingEnabled =
          onMainThread(&DebugDevSupportManager::setFastRefresh);
      devMenu.setHotLoadingEnabled = devSettings.setHotLoadingEnabled;
    }
    return [devSettings = std::move(devSettings),
            devMenu = std::move(devMenu),
            devUI = std::weak_ptr(devUI_),
            logBox = std::weak_ptr(logBox_)](
               const std::string& name,
               const ReactContext& context) -> std::shared_ptr<TurboModule> {
      const auto& jsInvoker = context.jsInvoker();
      if (name == DevSettingsModule::kModuleName) {
        return std::make_shared<DevSettingsModule>(jsInvoker, devSettings);
      }
      if (name == DevMenuModule::kModuleName) {
        return std::make_shared<DevMenuModule>(jsInvoker, devMenu);
      }
      if (name == DevLoadingViewModule::kModuleName) {
        return std::make_shared<DevLoadingViewModule>(jsInvoker, devUI);
      }
      if (name == LogBoxModule::kModuleName) {
        return std::make_shared<LogBoxModule>(jsInvoker, logBox);
      }
      return nullptr;
    };
  }

  void onInstanceDetached() override {
    // The new instance's app starts without the inspector, and adds its
    // items again.
    elementInspectorShown_ = false;
    appMenuItems_.clear();
    // LogBox goes with the instance that showed it, as Android's goes with
    // its module; what that instance still asks for is dropped.
    if (logBox_) {
      logBox_->close();
      logBox_.reset();
    }
  }

  void handleJsError(const JsErrorHandler::ProcessedError& error) override {
    // LogBox shows it.
    LOG(ERROR) << error;
  }

  void onAppLoaded(ReactSurface& surface) override {
    // Once the app runs, which the automation tool drives.
    driven_->start(surface.view());
  }

  // Shows LogBox and the dev UI in the active window, moving them as another
  // becomes active, or as it closes.
  void windowsChanged(const Windows& windows) override {
    AppWindow* window = windows.activeWindow();
    if (window == overlaid_) {
      return;
    }
    for (const auto& overlay : overlays_) {
      if (overlaid_ != nullptr) {
        overlaid_->removeOverlay(overlay.get());
      }
      if (window != nullptr) {
        window->addOverlay(overlay.get());
      }
    }
    overlaid_ = window;
    devMenu_->setWindow(window);
    if (window != nullptr) {
      logBoxSurface_->setWindow(window->surfaceId());
    }
  }

 private:
  // What the automation tool's settling reads of the app: its React instance's,
  // as the host attaches it, its mounts', its images' and its network's.
  DrivenClient::Probes drivenProbes(const Params& params) {
    return {
        .runWhenJavaScriptIdle =
            [this](std::function<void()> task) {
              if (auto host = host_.lock()) {
                host->runWhenJavaScriptIdle(std::move(task));
              }
            },
        .nextTimerFireTime = [this]() -> std::optional<gint64> {
          auto host = host_.lock();
          return host ? host->nextTimerFireTime() : std::nullopt;
        },
        .commitCount =
            [mountingManager = params.mountingManager] {
              return mountingManager->commitCount();
            },
        .hasPendingMounts =
            [mountingManager = params.mountingManager] {
              return mountingManager->hasPendingMounts();
            },
        .imagesLoading =
            [imageLoader = params.imageLoader] {
              return imageLoader->isLoading();
            },
        .networkInFlight = [] { return HttpRequest::anyInFlight(); },
    };
  }

  // The dev menu's items, as Android's and iOS's: what needs Metro only
  // while the app runs from it.
  std::vector<DevMenu::Item> devMenuItems() {
    std::vector<DevMenu::Item> items{
        {.item = {.label = "Reload"}, .choose = reloader()}};
    if (devServerHelper_) {
      items.push_back({.item = {.label = "Open DevTools"}, .choose = [this] {
                         openDebugger();
                       }});
    }
    if (devServerHelper_) {
      items.push_back(
          {.item =
               {.label = "Fast Refresh",
                .checkable = true,
                .checked = fastRefresh_},
           .choose = [this] { setFastRefresh(!fastRefresh_); }});
    }
    items.push_back(
        {.item =
             {.label = "Element Inspector",
              .checkable = true,
              .checked = elementInspectorShown_},
         .choose = [this] { toggleElementInspector(); }});
    for (const auto& title : appMenuItems_) {
      items.push_back(
          {.item = {.label = title, .section = 1}, .choose = [this, title] {
             emitToApp("didPressMenuItem", [title](auto& rt, auto& args) {
               auto event = facebook::jsi::Object(rt);
               event.setProperty(rt, "title", title);
               args.emplace_back(std::move(event));
             });
           }});
    }
    return items;
  }

  void showDevMenu() {
    devMenu_->show();
  }

  void openDebugger() {
    devServerHelper_->openDebugger();
  }

  // Shows or hides the Element Inspector, as iOS's RCTDevSettings does: the
  // app's AppContainer listens for the event.
  void toggleElementInspector() {
    if (emitToApp(
            "toggleElementInspector", [](auto& /*rt*/, auto& /*args*/) {})) {
      elementInspectorShown_ = !elementInspectorShown_;
    }
  }

  // Adds the app's item to the dev menu, as DevSettings.addMenuItem asks,
  // which says when it is chosen, as iOS's RCTDevSettings does.
  void addMenuItem(std::string title) {
    appMenuItems_.push_back(std::move(title));
  }

  // Emits `eventName` to the React instance's JavaScript. Returns whether
  // there is an instance.
  bool emitToApp(std::string eventName, DeviceEventArgs argFactory) {
    auto host = host_.lock();
    auto jsInvoker = host ? host->jsInvoker() : nullptr;
    if (!jsInvoker) {
      return false;
    }
    emitDeviceEvent(jsInvoker, std::move(eventName), std::move(argFactory));
    return true;
  }

  // Turns Fast Refresh on or off, as iOS's RCTDevSettings does: for the
  // React instance's app, and those of the reloads that follow.
  void setFastRefresh(bool enabled) {
    if (enabled == fastRefresh_) {
      return;
    }
    fastRefresh_ = enabled;
    if (auto host = host_.lock()) {
      host->callFunctionOnModule(
          "HMRClient", enabled ? "enable" : "disable", folly::dynamic::array());
    }
  }

  // Runs `action` on the main thread, if the manager is still there then.
  // Any thread.
  template <typename... Args>
  std::function<void(Args...)> onMainThread(
      void (DebugDevSupportManager::*action)(Args...)) {
    return [weakThis = weak_from_this(), action](Args... args) {
      runOnMainThread([weakThis, action, args...] {
        if (auto strongThis = weakThis.lock()) {
          (strongThis.get()->*action)(args...);
        }
      });
    };
  }

  // Reloads the app from Metro, as Metro, React Native DevTools and
  // DevSettings.reload ask: on the main thread, if the host still runs then.
  // Any thread.
  std::function<void()> reloader() const {
    return [host = host_] {
      runOnMainThread([host] {
        if (auto strongHost = host.lock()) {
          strongHost->reload();
        }
      });
    };
  }

  const Options options_;
  const std::string title_;
  // Whose active window DevTools records the frames of.
  const std::shared_ptr<const Windows> windows_;
  std::weak_ptr<ReactHost> host_;
  // Over the app's surface, while LogBox shows.
  const std::shared_ptr<ReactSurface> logBoxSurface_;
  const std::shared_ptr<DevUI> devUI_;
  // Over the active window.
  const std::unique_ptr<DevMenu> devMenu_;
  // What shows over the app, LogBox's surface and the dev UI, and the
  // window it shows in, which it leaves before the window goes.
  std::vector<GObjectRef<GtkWidget>> overlays_;
  AppWindow* overlaid_{nullptr};
  // While the app runs from Metro.
  std::unique_ptr<DevServerHelper> devServerHelper_;
  std::unique_ptr<ReactHostInspectorTarget> inspectorTarget_;
  // The React instance's LogBox.
  std::shared_ptr<LogBoxSurface> logBox_;
  // Whether the React instance's app shows the Element Inspector.
  bool elementInspectorShown_{false};
  // What the React instance's app added to the dev menu, in order.
  std::vector<std::string> appMenuItems_;
  // Whether Fast Refresh is on, for the app's run, as Metro's apps start.
  bool fastRefresh_{true};
  // What the app says to the automation tool's compositor, if it runs on one.
  const std::unique_ptr<DrivenClient> driven_;
};

} // namespace

std::shared_ptr<DevSupportManager> createDevSupportManager(
    DevSupportManager::Params params) {
  auto windows = params.windows;
  auto manager = std::make_shared<DebugDevSupportManager>(std::move(params));
  windows->addObserver(manager);
  return manager;
}

} // namespace rngtk
