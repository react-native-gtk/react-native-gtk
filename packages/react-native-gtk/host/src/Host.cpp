#include <rngtk/Host.h>

#include "AppWindow.h"
#include "DevelopmentAids.h"
#include "MainThread.h"
#include "Options.h"
#include "Packages.h"
#include "ReactHostFactory.h"
#include "WindowState.h"
#include "images/ImageLoader.h"
#include "input/SurfacePointerHandler.h"
#include "input/SurfaceTouchHandler.h"
#include "mounting/GtkMountingManager.h"

#include <folly/dynamic.h>
#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/runtime/ReactHost.h>
#include <react/utils/RunLoopObserverManager.h>

#include <iostream>
#include <memory>
#include <optional>

namespace {

using namespace facebook::react;

constexpr SurfaceId kSurfaceId = 1;

// The surface fills the window exactly. GTK sizes are in logical pixels,
// which are React Native's density-independent pixels.
LayoutConstraints layoutConstraints(
    const rngtk::WindowState::Metrics& metrics) {
  return LayoutConstraints{
      .minimumSize = metrics.window,
      .maximumSize = metrics.window,
      .layoutDirection = LayoutDirection::LeftToRight};
}

// Text scales with the desktop's text scaling, as iOS and Android scale it
// with their accessibility settings.
LayoutContext layoutContext(const rngtk::WindowState::Metrics& metrics) {
  return LayoutContext{
      .pointScaleFactor = metrics.scale,
      .fontSizeMultiplier = metrics.fontScale};
}

// Lays the surface out again as the window's metrics change.
class SurfaceLayout : public rngtk::WindowState::Observer {
 public:
  explicit SurfaceLayout(ReactHost& reactHost) : reactHost_(reactHost) {}

  void windowStateChanged(const rngtk::WindowState& state) override {
    // React Native ignores constraints that have not changed.
    const auto metrics = state.metrics();
    reactHost_.setSurfaceConstraints(
        kSurfaceId, layoutConstraints(metrics), layoutContext(metrics));
  }

 private:
  ReactHost& reactHost_;
};

struct Host {
  rngtk::Options options;
  std::vector<std::unique_ptr<rngtk::Package>> packages;
  // What the packages changed, with the host's defaults for the rest.
  rngtk::ApplicationConfig config;
  bool loadFailed{false};
  std::shared_ptr<rngtk::WindowState> windowState{
      std::make_shared<rngtk::WindowState>()};
  std::unique_ptr<rngtk::AppWindow> window;
  std::shared_ptr<rngtk::ImageLoader> imageLoader;
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
  guint mainLoopObserverId{0};
  std::unique_ptr<ReactHost> reactHost;
  std::shared_ptr<SurfaceLayout> surfaceLayout;
  std::unique_ptr<rngtk::SurfaceTouchHandler> touchHandler;
  std::unique_ptr<rngtk::SurfacePointerHandler> pointerHandler;
};

void printLoadError(const rngtk::Options& options) {
  if (options.devServer) {
    std::cerr << "Could not load the app from Metro at "
              << options.devServer->host << ':' << options.devServer->port;
    if (!options.bundlePath.empty()) {
      std::cerr << ", or from " << options.bundlePath;
    }
    std::cerr << ". Start Metro with `react-native start`.\n";
  } else {
    std::cerr << "Could not load " << options.bundlePath << '\n';
  }
}

void onActivate(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);
  const auto& options = host->options;
  host->window = std::make_unique<rngtk::AppWindow>(
      application, options.appName, host->windowState);

  host->imageLoader =
      std::make_shared<rngtk::ImageLoader>(getHttpClientFactory());
  auto contextContainer =
      rngtk::createContextContainer(host->imageLoader, host->windowState);
  host->mountingManager =
      std::make_shared<rngtk::GtkMountingManager>(contextContainer);
  host->runLoopObserverManager = std::make_shared<RunLoopObserverManager>();
  host->reactHost = rngtk::createReactHost(
      options,
      host->windowState,
      host->imageLoader,
      contextContainer,
      host->mountingManager,
      host->runLoopObserverManager,
      rngtk::packageModuleProvider(host->packages),
      host->config.setColorScheme);
  host->surfaceLayout = std::make_shared<SurfaceLayout>(*host->reactHost);
  host->windowState->addObserver(host->surfaceLayout);

  GtkWidget* surfaceView = host->mountingManager->createSurfaceView(
      kSurfaceId, [window = host->window.get()](int /*width*/, int /*height*/) {
        window->updateMetrics();
      });
  host->window->setSurfaceView(surfaceView);
  const auto findTarget =
      [weakMountingManager = std::weak_ptr(host->mountingManager)](
          Point point) -> std::optional<rngtk::TouchTarget> {
    if (auto mountingManager = weakMountingManager.lock()) {
      return mountingManager->findTouchTarget(kSurfaceId, point);
    }
    return std::nullopt;
  };
  const auto isViewInside = [weakMountingManager =
                                 std::weak_ptr(host->mountingManager)](
                                Tag tag, Tag ancestor) {
    auto mountingManager = weakMountingManager.lock();
    return mountingManager && mountingManager->isViewInside(tag, ancestor);
  };
  host->touchHandler =
      std::make_unique<rngtk::SurfaceTouchHandler>(surfaceView, findTarget);
  host->pointerHandler = std::make_unique<rngtk::SurfacePointerHandler>(
      surfaceView, *host->touchHandler, findTarget, isViewInside);

  if (!host->reactHost->loadScript(options.bundlePath, options.entry)) {
    printLoadError(options);
    host->loadFailed = true;
    g_application_quit(G_APPLICATION(application));
    return;
  }
  // At the default window size; the window reports its real size once it is
  // shown.
  const auto metrics = host->windowState->metrics();
  host->reactHost->startSurface(
      kSurfaceId,
      options.appName,
      folly::dynamic::object(),
      layoutConstraints(metrics),
      layoutContext(metrics));

  // React Native delivers the events of each main loop iteration to
  // JavaScript, as iOS does from its run loop.
  host->mainLoopObserverId = rngtk::observeMainLoop(
      [runLoopObserverManager = host->runLoopObserverManager] {
        runLoopObserverManager->onRender();
      });
  gtk_window_present(host->window->window());

  rngtk::startDevelopmentAids(
      host->window->window(),
      surfaceView,
      *host->touchHandler,
      *host->pointerHandler);
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  if (host->mainLoopObserverId != 0) {
    g_source_remove(host->mainLoopObserverId);
  }
  host->touchHandler.reset();
  host->pointerHandler.reset();
  host->surfaceLayout.reset();
  if (host->reactHost) {
    host->reactHost->stopAllSurfaces();
    host->reactHost.reset();
  }
  host->mountingManager.reset();
  host->window.reset();
}

} // namespace

namespace rngtk {

int runHost(
    int argc,
    char** argv,
    std::vector<std::unique_ptr<Package>> packages) {
  auto options = parseOptions(argc, argv);
  if (!options) {
    return 2;
  }
  auto config = configureApplication(packages);
  if (!config) {
    return 1;
  }
  overrideFeatureFlags();

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  Host host{
      .options = std::move(*options),
      .packages = std::move(packages),
      .config = std::move(*config)};
  // The application ID will come from the app's configuration.
  auto* app = GTK_APPLICATION(g_object_new(
      host.config.applicationType,
      "flags",
      G_APPLICATION_DEFAULT_FLAGS,
      nullptr));
  g_signal_connect(app, "activate", G_CALLBACK(onActivate), &host);
  g_signal_connect(app, "shutdown", G_CALLBACK(onShutdown), &host);
  // Only the program name: GApplication would treat the rest as files to open.
  int status = g_application_run(G_APPLICATION(app), 1, argv);
  g_object_unref(app);
  return host.loadFailed ? 1 : status;
}

} // namespace rngtk
