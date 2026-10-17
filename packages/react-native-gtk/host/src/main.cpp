#include "GtkMountingManager.h"
#include "PlatformConstantsModule.h"

#include <folly/dynamic.h>
#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/http/IHttpClient.h>
#include <react/http/IWebSocketClient.h>
#include <react/logging/DefaultLogger.h>
#include <react/logging/DefaultOnJsErrorHandler.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/runtime/ReactHost.h>
#include <react/utils/ContextContainer.h>
#include <react/utils/RunLoopObserverManager.h>

#include <iostream>
#include <memory>
#include <string>

namespace {

using namespace facebook::react;

constexpr SurfaceId kSurfaceId = 1;
constexpr int kWindowWidth = 800;
constexpr int kWindowHeight = 600;

struct Host {
  std::string bundlePath;
  std::string appName;
  std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
  std::unique_ptr<ReactHost> reactHost;
};

std::unique_ptr<ReactHost> createReactHost(
    const std::string& appName,
    std::shared_ptr<RunLoopObserverManager> runLoopObserverManager) {
  ReactInstanceConfig config;
  config.appId = appName;
  // Metro cannot be reached until the host has real HTTP and WebSocket
  // clients, so bundles are loaded from files.
  config.enableDevMode = false;
  config.enableInspector = false;

  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(HttpClientFactoryKey, getHttpClientFactory());
  contextContainer->insert(
      WebSocketClientFactoryKey, getWebSocketClientFactory());

  // Consulted before ReactCxxPlatform's own modules.
  TurboModuleProviders turboModuleProviders{
      [](const std::string& name,
         const std::shared_ptr<CallInvoker>& jsInvoker)
          -> std::shared_ptr<TurboModule> {
        if (name == rngtk::PlatformConstantsModule::kModuleName) {
          return std::make_shared<rngtk::PlatformConstantsModule>(jsInvoker);
        }
        return nullptr;
      }};

  return std::make_unique<ReactHost>(
      std::move(config),
      std::make_shared<rngtk::GtkMountingManager>(),
      std::move(runLoopObserverManager),
      std::move(contextContainer),
      getDefaultOnJsErrorFunc(),
      getDefaultLogger(),
      /*devUIDelegate=*/nullptr,
      std::move(turboModuleProviders));
}

gboolean onTick(
    GtkWidget* /*widget*/,
    GdkFrameClock* /*frameClock*/,
    gpointer runLoopObserverManager) {
  // React Native flushes events and effects at frame boundaries.
  static_cast<RunLoopObserverManager*>(runLoopObserverManager)->onRender();
  return G_SOURCE_CONTINUE;
}

void onActivate(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);

  GtkWidget* window = gtk_application_window_new(application);
  gtk_window_set_title(GTK_WINDOW(window), host->appName.c_str());
  gtk_window_set_default_size(GTK_WINDOW(window), kWindowWidth, kWindowHeight);

  host->runLoopObserverManager = std::make_shared<RunLoopObserverManager>();
  host->reactHost =
      createReactHost(host->appName, host->runLoopObserverManager);
  if (!host->reactHost->loadScript(host->bundlePath, host->bundlePath)) {
    std::cerr << "Could not load " << host->bundlePath << '\n';
    g_application_quit(G_APPLICATION(application));
    return;
  }

  Size size{.width = kWindowWidth, .height = kWindowHeight};
  host->reactHost->startSurface(
      kSurfaceId,
      host->appName,
      folly::dynamic::object(),
      LayoutConstraints{
          .minimumSize = size,
          .maximumSize = size,
          .layoutDirection = LayoutDirection::LeftToRight},
      LayoutContext{
          .pointScaleFactor =
              static_cast<Float>(gtk_widget_get_scale_factor(window))});

  gtk_widget_add_tick_callback(
      window, onTick, host->runLoopObserverManager.get(), nullptr);
  gtk_window_present(GTK_WINDOW(window));
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  if (host->reactHost) {
    host->reactHost->stopAllSurfaces();
    host->reactHost.reset();
  }
}

} // namespace

int main(int argc, char** argv) {
  if (argc != 3) {
    std::cerr << "Usage: " << argv[0] << " <bundle> <app-name>\n";
    return 2;
  }

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  Host host{.bundlePath = argv[1], .appName = argv[2]};
  // The application ID will come from the app's configuration.
  GtkApplication* app = gtk_application_new(nullptr, G_APPLICATION_DEFAULT_FLAGS);
  g_signal_connect(app, "activate", G_CALLBACK(onActivate), &host);
  g_signal_connect(app, "shutdown", G_CALLBACK(onShutdown), &host);
  // Only the program name: GApplication would treat the rest as files to open.
  int status = g_application_run(G_APPLICATION(app), 1, argv);
  g_object_unref(app);
  return status;
}
