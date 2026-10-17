#include "GtkMountingManager.h"
#include "PlatformConstantsModule.h"
#include "SurfaceTouchHandler.h"

#include <folly/dynamic.h>
#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/http/IHttpClient.h>
#include <react/http/IWebSocketClient.h>
#include <react/logging/DefaultLogger.h>
#include <react/logging/DefaultOnJsErrorHandler.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/runtime/ReactHost.h>
#include <react/utils/ContextContainer.h>
#include <react/utils/RunLoopObserverManager.h>

#include <algorithm>
#include <cstdio>
#include <functional>
#include <iostream>
#include <memory>
#include <string>

namespace {

using namespace facebook::react;

constexpr SurfaceId kSurfaceId = 1;
constexpr int kDefaultWindowWidth = 800;
constexpr int kDefaultWindowHeight = 600;

struct Host {
  std::string bundlePath;
  std::string appName;
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
  std::unique_ptr<ReactHost> reactHost;
  std::unique_ptr<rngtk::SurfaceTouchHandler> touchHandler;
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

std::unique_ptr<ReactHost> createReactHost(
    const std::string& appName,
    std::shared_ptr<rngtk::GtkMountingManager> mountingManager,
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
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());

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
      std::move(mountingManager),
      std::move(runLoopObserverManager),
      std::move(contextContainer),
      getDefaultOnJsErrorFunc(),
      getDefaultLogger(),
      /*devUIDelegate=*/nullptr,
      std::move(turboModuleProviders));
}

// The surface fills its widget exactly. GTK sizes are in logical pixels,
// which are React Native's density-independent pixels.
LayoutConstraints layoutConstraintsForSize(int width, int height) {
  Size size{
      .width = static_cast<Float>(width), .height = static_cast<Float>(height)};
  return LayoutConstraints{
      .minimumSize = size,
      .maximumSize = size,
      .layoutDirection = LayoutDirection::LeftToRight};
}

LayoutContext layoutContextForWidget(GtkWidget* widget) {
  return LayoutContext{
      .pointScaleFactor =
          static_cast<Float>(gtk_widget_get_scale_factor(widget))};
}

gboolean onTick(
    GtkWidget* /*widget*/,
    GdkFrameClock* /*frameClock*/,
    gpointer runLoopObserverManager) {
  // React Native flushes events and effects at frame boundaries.
  static_cast<RunLoopObserverManager*>(runLoopObserverManager)->onRender();
  return G_SOURCE_CONTINUE;
}

// Development aids, to check the host without a person at the screen:
// - RNGTK_CLICK=<x>,<y>[,<milliseconds>][;<x>,<y>...] clicks those points of
//   the surface, one after the other, after it opens. Each press lasts the
//   given time (100 by default).
// - RNGTK_SCREENSHOT=<file.png> saves the surface to that file once it has
//   settled (a second after it opens, or after the last click), then quits.
constexpr guint kClickDelayMs = 400;
constexpr guint kDefaultClickDurationMs = 100;
constexpr guint kTimeBetweenClicksMs = 500;
constexpr guint kScreenshotDelayMs = 1000;
constexpr guint kSettleTimeMs = 600;

void runAfter(guint delayMs, std::function<void()> task) {
  using Task = std::function<void()>;
  g_timeout_add_full(
      G_PRIORITY_DEFAULT,
      delayMs,
      [](gpointer data) -> gboolean {
        (*static_cast<Task*>(data))();
        return G_SOURCE_REMOVE;
      },
      new Task(std::move(task)),
      [](gpointer data) { delete static_cast<Task*>(data); });
}

// Returns when the last click ends, in milliseconds after the surface opens.
guint scheduleClicks(Host* host, const std::string& clicks) {
  // All of them run before the screenshot, while the handler exists.
  auto* touchHandler = host->touchHandler.get();
  guint start = kClickDelayMs;
  guint end = 0;
  size_t position = 0;
  while (position < clicks.size()) {
    const size_t separator = std::min(clicks.find(';', position), clicks.size());
    const std::string click = clicks.substr(position, separator - position);
    position = separator + 1;

    Point point;
    guint durationMs = kDefaultClickDurationMs;
    if (std::sscanf(click.c_str(), "%f,%f,%u", &point.x, &point.y, &durationMs) <
        2) {
      std::cerr << "Clicks in RNGTK_CLICK must be <x>,<y>[,<milliseconds>], "
                << "not " << click << '\n';
      continue;
    }
    runAfter(start, [touchHandler, point] { touchHandler->touchBegan(point); });
    end = start + durationMs;
    runAfter(end, [touchHandler, point] { touchHandler->touchEnded(point); });
    start = end + kTimeBetweenClicksMs;
  }
  return end;
}

gboolean saveScreenshot(gpointer data) {
  GtkWidget* surfaceView = GTK_WIDGET(data);
  const int width = gtk_widget_get_width(surfaceView);
  const int height = gtk_widget_get_height(surfaceView);

  GdkPaintable* paintable = gtk_widget_paintable_new(surfaceView);
  GtkSnapshot* snapshot = gtk_snapshot_new();
  gdk_paintable_snapshot(paintable, snapshot, width, height);
  if (GskRenderNode* node = gtk_snapshot_free_to_node(snapshot)) {
    graphene_rect_t viewport;
    graphene_rect_init(
        &viewport, 0, 0, static_cast<float>(width), static_cast<float>(height));
    GskRenderer* renderer =
        gtk_native_get_renderer(gtk_widget_get_native(surfaceView));
    GdkTexture* texture = gsk_renderer_render_texture(renderer, node, &viewport);
    const char* path = g_getenv("RNGTK_SCREENSHOT");
    if (!gdk_texture_save_to_png(texture, path)) {
      std::cerr << "Could not save " << path << '\n';
    }
    g_object_unref(texture);
    gsk_render_node_unref(node);
  }
  g_object_unref(paintable);

  gtk_window_close(GTK_WINDOW(gtk_widget_get_root(surfaceView)));
  return G_SOURCE_REMOVE;
}

void onActivate(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);

  GtkWidget* window = gtk_application_window_new(application);
  gtk_window_set_title(GTK_WINDOW(window), host->appName.c_str());
  gtk_window_set_default_size(
      GTK_WINDOW(window), kDefaultWindowWidth, kDefaultWindowHeight);

  host->mountingManager = std::make_shared<rngtk::GtkMountingManager>();
  host->runLoopObserverManager = std::make_shared<RunLoopObserverManager>();
  host->reactHost = createReactHost(
      host->appName, host->mountingManager, host->runLoopObserverManager);

  GtkWidget* surfaceView = host->mountingManager->createSurfaceView(
      kSurfaceId, [host, window](int width, int height) {
        if (!host->reactHost) {
          return;
        }
        host->reactHost->setSurfaceConstraints(
            kSurfaceId,
            layoutConstraintsForSize(width, height),
            layoutContextForWidget(window));
      });
  gtk_window_set_child(GTK_WINDOW(window), surfaceView);
  host->touchHandler = std::make_unique<rngtk::SurfaceTouchHandler>(
      surfaceView,
      [weakMountingManager = std::weak_ptr(host->mountingManager)](
          Point point) -> std::optional<rngtk::TouchTarget> {
        if (auto mountingManager = weakMountingManager.lock()) {
          return mountingManager->findTouchTarget(kSurfaceId, point);
        }
        return std::nullopt;
      });

  if (!host->reactHost->loadScript(host->bundlePath, host->bundlePath)) {
    std::cerr << "Could not load " << host->bundlePath << '\n';
    g_application_quit(G_APPLICATION(application));
    return;
  }
  // Starts at the default window size; the window reports its real size once
  // it is shown.
  host->reactHost->startSurface(
      kSurfaceId,
      host->appName,
      folly::dynamic::object(),
      layoutConstraintsForSize(kDefaultWindowWidth, kDefaultWindowHeight),
      layoutContextForWidget(window));

  gtk_widget_add_tick_callback(
      window, onTick, host->runLoopObserverManager.get(), nullptr);
  gtk_window_present(GTK_WINDOW(window));

  guint lastClickEnd = 0;
  if (const char* clicks = g_getenv("RNGTK_CLICK")) {
    lastClickEnd = scheduleClicks(host, clicks);
  }
  if (g_getenv("RNGTK_SCREENSHOT") != nullptr) {
    g_timeout_add(
        std::max(kScreenshotDelayMs, lastClickEnd + kSettleTimeMs),
        saveScreenshot,
        surfaceView);
  }
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  host->touchHandler.reset();
  if (host->reactHost) {
    host->reactHost->stopAllSurfaces();
    host->reactHost.reset();
  }
  host->mountingManager.reset();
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
