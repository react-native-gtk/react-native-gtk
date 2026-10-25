#include <rngtk/Host.h>

#include "AppWindow.h"
#ifdef RNGTK_DEV
#include "DevelopmentAids.h"
#include "devsupport/DevUI.h"
#endif
#include "MainThread.h"
#include "Options.h"
#include "Packages.h"
#include "ReactHost.h"
#include "WindowState.h"
#include "images/ImageLoader.h"
#include "input/SurfacePointerHandler.h"
#include "input/SurfaceTouchHandler.h"
#include "modules/AnimatedModuleProvider.h"
#include "modules/ModuleProviders.h"
#include "mounting/GtkMountingManager.h"
#include "network/NetworkThread.h"

#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/utils/RunLoopObserverManager.h>

#include <iostream>
#include <memory>
#include <optional>
#include <string>

namespace {

using namespace facebook::react;

// The app's surface, and LogBox's in development builds. React Native's root
// tags end in 1, apart from its views' tags.
constexpr SurfaceId kSurfaceId = 1;
#ifdef RNGTK_DEV
constexpr SurfaceId kLogBoxSurfaceId = 11;
#endif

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

// Lays the running surfaces out again as the window's metrics change.
class SurfaceLayout : public rngtk::WindowState::Observer {
 public:
  explicit SurfaceLayout(rngtk::ReactHost& reactHost) : reactHost_(reactHost) {}

  void windowStateChanged(const rngtk::WindowState& state) override {
    // React Native ignores constraints that have not changed.
    const auto metrics = state.metrics();
    for (const auto surfaceId : reactHost_.runningSurfaces()) {
      reactHost_.setSurfaceConstraints(
          surfaceId, layoutConstraints(metrics), layoutContext(metrics));
    }
  }

 private:
  rngtk::ReactHost& reactHost_;
};

// What turns a surface view's input into React Native's events.
struct SurfaceInput {
  std::unique_ptr<rngtk::SurfaceTouchHandler> touchHandler;
  std::unique_ptr<rngtk::SurfacePointerHandler> pointerHandler;
};

SurfaceInput createSurfaceInput(
    GtkWidget* surfaceView,
    SurfaceId surfaceId,
    const std::shared_ptr<rngtk::GtkMountingManager>& mountingManager) {
  const auto findTarget =
      [weakMountingManager = std::weak_ptr(mountingManager),
       surfaceId](Point point) -> std::optional<rngtk::TouchTarget> {
    if (auto mountingManager = weakMountingManager.lock()) {
      return mountingManager->findTouchTarget(surfaceId, point);
    }
    return std::nullopt;
  };
  const auto isViewInside = [weakMountingManager = std::weak_ptr(
                                 mountingManager)](Tag tag, Tag ancestor) {
    auto mountingManager = weakMountingManager.lock();
    return mountingManager && mountingManager->isViewInside(tag, ancestor);
  };
  SurfaceInput input;
  input.touchHandler =
      std::make_unique<rngtk::SurfaceTouchHandler>(surfaceView, findTarget);
  input.pointerHandler = std::make_unique<rngtk::SurfacePointerHandler>(
      surfaceView, *input.touchHandler, findTarget, isViewInside);
  return input;
}

struct Host {
  rngtk::Options options;
  // The window's title.
  std::string title;
  std::vector<std::unique_ptr<rngtk::Package>> packages;
  // What the packages changed, with the host's defaults for the rest.
  rngtk::ApplicationConfig config;
  bool loadFailed{false};
  std::shared_ptr<rngtk::WindowState> windowState{
      std::make_shared<rngtk::WindowState>()};
  std::unique_ptr<rngtk::AppWindow> window;
  // JavaScript's Blobs, which networking, WebSockets and images share.
  std::shared_ptr<rngtk::BlobStore> blobs{std::make_shared<rngtk::BlobStore>()};
  std::shared_ptr<rngtk::ImageLoader> imageLoader;
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
  guint mainLoopObserverId{0};
  std::shared_ptr<rngtk::ReactHost> reactHost;
  std::shared_ptr<SurfaceLayout> surfaceLayout;
  // The app's surface, which the window shows.
  GtkWidget* surfaceView{nullptr};
  SurfaceInput input;
#ifdef RNGTK_DEV
  // LogBox's surface, over the app's, and what React Native shows while
  // developing.
  GtkWidget* logBoxView{nullptr};
  SurfaceInput logBoxInput;
  std::shared_ptr<rngtk::DevUI> devUI;
#endif
};

void printLoadError(const rngtk::Options& options) {
#ifdef RNGTK_DEV
  if (options.devServer) {
    std::cerr << "Could not load the app from Metro at "
              << options.devServer->host << ':' << options.devServer->port;
    if (!options.bundlePath.empty()) {
      std::cerr << ", or from " << options.bundlePath;
    }
    std::cerr << ". Start Metro with `react-native start`.\n";
    return;
  }
#endif
  std::cerr << "Could not load " << options.bundlePath << '\n';
}

#ifdef RNGTK_DEV
// Starts LogBox's surface, and shows it over the app's.
void showLogBox(Host& host) {
  if (!host.reactHost) {
    return;
  }
  if (!host.reactHost->isSurfaceRunning(kLogBoxSurfaceId)) {
    const auto metrics = host.windowState->metrics();
    host.reactHost->startSurface(
        kLogBoxSurfaceId,
        "LogBox",
        layoutConstraints(metrics),
        layoutContext(metrics));
  }
  gtk_widget_set_visible(host.logBoxView, TRUE);
}

// Hides LogBox's surface, and stops it.
void hideLogBox(Host& host) {
  gtk_widget_set_visible(host.logBoxView, FALSE);
  if (host.reactHost && host.reactHost->isSurfaceRunning(kLogBoxSurfaceId)) {
    host.reactHost->stopSurface(kLogBoxSurfaceId);
  }
}

// Shows what React Native shows while developing, over the app's surface:
// LogBox, in a surface of its own, then the dev UI's banners. Call before
// React Native starts.
void startDevSupport(Host& host) {
  host.logBoxView = host.mountingManager->createSurfaceView(
      kLogBoxSurfaceId, [](int /*width*/, int /*height*/) {});
  gtk_widget_set_visible(host.logBoxView, FALSE);
  host.window->addOverlay(host.logBoxView);
  host.logBoxInput = createSurfaceInput(
      host.logBoxView, kLogBoxSurfaceId, host.mountingManager);

  const auto& devServer = host.options.devServer;
  host.devUI = rngtk::DevUI::create(
      *host.window,
      devServer ? devServer->host + ":" + std::to_string(devServer->port)
                : "Metro");
}
#endif

void onActivate(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);
  // Launched again, with an application ID: the running app shows its
  // window.
  if (host->window) {
    gtk_window_present(host->window->window());
    return;
  }
  const auto& options = host->options;
  host->window = std::make_unique<rngtk::AppWindow>(
      application, host->title, host->windowState);

  host->imageLoader = std::make_shared<rngtk::ImageLoader>(host->blobs);
  auto contextContainer =
      rngtk::createContextContainer(host->imageLoader, host->windowState);
  host->mountingManager = std::make_shared<rngtk::GtkMountingManager>(
      contextContainer, host->packages);
  host->runLoopObserverManager = std::make_shared<RunLoopObserverManager>();
#ifdef RNGTK_DEV
  startDevSupport(*host);
#endif
  rngtk::ReactHost::Config reactHostConfig{
      .options = options,
      .contextContainer = contextContainer,
      .mountingManager = host->mountingManager,
      .runLoopObserverManager = host->runLoopObserverManager,
      .modules = [host] {
        return rngtk::TurboModuleProviders{
            rngtk::packageModuleProvider(host->packages),
            rngtk::createModuleProvider(
                host->windowState,
                host->imageLoader,
                host->blobs,
                host->config.setColorScheme),
            rngtk::createAnimatedModuleProvider(
                GTK_WIDGET(host->window->window()))};
      }};
#ifdef RNGTK_DEV
  reactHostConfig.title = host->title;
  reactHostConfig.devUI = host->devUI;
  reactHostConfig.showLogBox = [host] { showLogBox(*host); };
  reactHostConfig.hideLogBox = [host] { hideLogBox(*host); };
#endif
  host->reactHost =
      std::make_shared<rngtk::ReactHost>(std::move(reactHostConfig));

  host->surfaceView = host->mountingManager->createSurfaceView(
      kSurfaceId, [window = host->window.get()](int /*width*/, int /*height*/) {
        window->updateMetrics();
      });
  host->window->setSurfaceView(host->surfaceView);
  host->input =
      createSurfaceInput(host->surfaceView, kSurfaceId, host->mountingManager);

  host->reactHost->load([host, application](bool loaded) {
    if (!loaded) {
      printLoadError(host->options);
      host->loadFailed = true;
      g_application_quit(G_APPLICATION(application));
      return;
    }
#ifdef RNGTK_DEV
    // Once the app runs, which input and screenshots are for.
    rngtk::startDevelopmentAids(
        host->window->window(),
        host->surfaceView,
        *host->input.touchHandler,
        *host->input.pointerHandler);
#endif
  });
  if (host->loadFailed) {
    return;
  }
  host->surfaceLayout = std::make_shared<SurfaceLayout>(*host->reactHost);
  host->windowState->addObserver(host->surfaceLayout);

  // At the default window size; the window reports its real size once it is
  // shown. React Native runs it once the app's JavaScript has loaded.
  const auto metrics = host->windowState->metrics();
  host->reactHost->startSurface(
      kSurfaceId,
      options.appName,
      layoutConstraints(metrics),
      layoutContext(metrics));

  // React Native delivers the events of each main loop iteration to
  // JavaScript, as iOS does from its run loop.
  host->mainLoopObserverId = rngtk::observeMainLoop(
      [runLoopObserverManager = host->runLoopObserverManager] {
        runLoopObserverManager->onRender();
      });
  gtk_window_present(host->window->window());
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  if (host->mainLoopObserverId != 0) {
    g_source_remove(host->mainLoopObserverId);
  }
  host->input = {};
#ifdef RNGTK_DEV
  host->logBoxInput = {};
#endif
  host->surfaceLayout.reset();
  // Stops the surfaces and the React instance.
  host->reactHost.reset();
#ifdef RNGTK_DEV
  host->devUI.reset();
#endif
  host->mountingManager.reset();
  host->window.reset();
}

// `bundle`, relative to the executable's directory, if the file exists, or
// empty.
std::string findBundle(const std::string& bundle) {
  if (bundle.empty()) {
    return "";
  }
  gchar* executable = g_file_read_link("/proc/self/exe", nullptr);
  if (executable == nullptr) {
    return "";
  }
  gchar* directory = g_path_get_dirname(executable);
  gchar* path = g_build_filename(directory, bundle.c_str(), nullptr);
  gchar* canonical = g_canonicalize_filename(path, nullptr);
  std::string found =
      g_file_test(canonical, G_FILE_TEST_IS_REGULAR) ? canonical : "";
  g_free(canonical);
  g_free(path);
  g_free(directory);
  g_free(executable);
  return found;
}

} // namespace

namespace rngtk {

int runHost(int argc, char** argv, App app) {
  auto options = parseOptions(argc, argv, app.name, findBundle(app.bundle));
  if (!options) {
    return 2;
  }
  if (!app.applicationId.empty() &&
      !g_application_id_is_valid(app.applicationId.c_str())) {
    std::cerr << app.applicationId << " is no valid application ID.\n";
    return 1;
  }
  auto config = configureApplication(app.packages);
  if (!config) {
    return 1;
  }
  overrideFeatureFlags();

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  // In the app's data directory, named by its application ID, or its name.
  gchar* cookies = g_build_filename(
      g_get_user_data_dir(),
      app.applicationId.empty() ? options->appName.c_str()
                                : app.applicationId.c_str(),
      "cookies.sqlite",
      nullptr);
  NetworkThread::keepCookiesIn(cookies);
  g_free(cookies);

  const std::string title = !app.title.empty() ? app.title : options->appName;
  Host host{
      .options = std::move(*options),
      .title = title,
      .packages = std::move(app.packages),
      .config = std::move(*config)};
  auto* application = GTK_APPLICATION(g_object_new(
      host.config.applicationType,
      "application-id",
      app.applicationId.empty() ? nullptr : app.applicationId.c_str(),
      "flags",
      G_APPLICATION_DEFAULT_FLAGS,
      nullptr));
  g_signal_connect(application, "activate", G_CALLBACK(onActivate), &host);
  g_signal_connect(application, "shutdown", G_CALLBACK(onShutdown), &host);
  // Only the program name: GApplication would treat the rest as files to open.
  int status = g_application_run(G_APPLICATION(application), 1, argv);
  g_object_unref(application);
  return host.loadFailed ? 1 : status;
}

} // namespace rngtk
