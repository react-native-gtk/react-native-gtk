#include "GtkMountingManager.h"
#include "PlatformConstantsModule.h"
#include "SurfacePointerHandler.h"
#include "SurfaceTouchHandler.h"

#include <folly/dynamic.h>
#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/featureflags/ReactNativeFeatureFlags.h>
#include <react/featureflags/ReactNativeFeatureFlagsDefaults.h>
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
#include <cstdlib>
#include <optional>
#include <functional>
#include <iostream>
#include <memory>
#include <string>

namespace {

using namespace facebook::react;

constexpr SurfaceId kSurfaceId = 1;
constexpr int kDefaultWindowWidth = 800;
constexpr int kDefaultWindowHeight = 600;

struct DevServer {
  std::string host;
  uint32_t port;
};

struct Options {
  std::string appName;
  // Where the app comes from: Metro, with the bundle as a fallback when both
  // are set.
  std::optional<DevServer> devServer;
  std::string bundlePath;
  // The entry file Metro bundles, without its extension.
  std::string entry;
};

struct Host {
  Options options;
  bool loadFailed{false};
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
  std::unique_ptr<ReactHost> reactHost;
  std::unique_ptr<rngtk::SurfaceTouchHandler> touchHandler;
  std::unique_ptr<rngtk::SurfacePointerHandler> pointerHandler;
};

class FeatureFlags : public ReactNativeFeatureFlagsDefaults {
 public:
  // Pressable's onHoverIn and onHoverOut then use pointer events, which the
  // host sends. Otherwise they use mouse events, which only some
  // out-of-tree platforms add to React Native's core.
  bool shouldPressibilityUseW3CPointerEventsForHover() override {
    return true;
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

std::shared_ptr<const ContextContainer> createContextContainer() {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(HttpClientFactoryKey, getHttpClientFactory());
  contextContainer->insert(
      WebSocketClientFactoryKey, getWebSocketClientFactory());
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());
  return contextContainer;
}

std::unique_ptr<ReactHost> createReactHost(
    const Options& options,
    std::shared_ptr<const ContextContainer> contextContainer,
    std::shared_ptr<rngtk::GtkMountingManager> mountingManager,
    std::shared_ptr<RunLoopObserverManager> runLoopObserverManager) {
  ReactInstanceConfig config;
  config.appId = options.appName;
  // Shown in Metro and the debugger's list of apps.
  config.deviceName = g_get_host_name();
  // Loading from Metro brings reload, Fast Refresh and the debugger.
  config.enableDevMode = options.devServer.has_value();
  config.enableInspector = options.devServer.has_value();
  if (options.devServer) {
    config.devServerHost = options.devServer->host;
    config.devServerPort = options.devServer->port;
  }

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

// Development aids, to check the host without a person at the screen. After
// the surface opens, they type, then hover, then click:
// - RNGTK_TYPE=<text> types the text into the focused text input, through
//   GTK's editing API rather than key events (so without onKeyPress). A
//   newline presses Return.
// - RNGTK_HOVER=<x>,<y>[;<x>,<y>...] moves the mouse pointer to those points
//   of the surface, one after the other, and leaves it on the last.
// - RNGTK_CLICK=<x>,<y>[,<milliseconds>][;<x>,<y>...] clicks those points of
//   the surface, one after the other. Each press lasts the given time (100
//   by default).
// - RNGTK_SCREENSHOT=<file.png> saves the surface to that file once it has
//   settled (a second after it opens, or after the last click or typing),
//   then quits. RNGTK_SCREENSHOT_DELAY=<milliseconds> sets another time.
constexpr guint kClickDelayMs = 400;
constexpr guint kDefaultClickDurationMs = 100;
constexpr guint kTimeBetweenClicksMs = 500;
constexpr guint kTimeBetweenHoversMs = 300;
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

// Starts moving `start` milliseconds after the surface opens. Returns when
// the last move happens.
guint scheduleHovers(Host* host, const std::string& points, guint start) {
  auto* pointerHandler = host->pointerHandler.get();
  guint time = start;
  size_t position = 0;
  while (position < points.size()) {
    const size_t separator = std::min(points.find(';', position), points.size());
    const std::string text = points.substr(position, separator - position);
    position = separator + 1;
    Point point;
    if (std::sscanf(text.c_str(), "%f,%f", &point.x, &point.y) != 2) {
      std::cerr << "Points in RNGTK_HOVER must be <x>,<y>, not " << text
                << '\n';
      continue;
    }
    runAfter(time, [pointerHandler, point] {
      pointerHandler->pointerMoved(point, GdkModifierType{});
    });
    time += kTimeBetweenHoversMs;
  }
  return time - kTimeBetweenHoversMs;
}

// Starts clicking `start` milliseconds after the surface opens. Returns when
// the last click ends.
guint scheduleClicks(Host* host, const std::string& clicks, guint start) {
  // All of them run before the screenshot, while the handler exists.
  auto* touchHandler = host->touchHandler.get();
  guint end = start;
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

void typeText(GtkWidget* window, const std::string& text) {
  GtkWidget* focus = gtk_root_get_focus(GTK_ROOT(window));
  if (focus == nullptr) {
    std::cerr << "RNGTK_TYPE: no text input has the focus\n";
    return;
  }
  size_t start = 0;
  while (start <= text.size()) {
    const size_t newline = std::min(text.find('\n', start), text.size());
    const std::string line = text.substr(start, newline - start);
    if (GTK_IS_TEXT(focus)) {
      int position = gtk_editable_get_position(GTK_EDITABLE(focus));
      gtk_editable_insert_text(
          GTK_EDITABLE(focus), line.c_str(), static_cast<int>(line.size()), &position);
      gtk_editable_set_position(GTK_EDITABLE(focus), position);
      if (newline < text.size()) {
        g_signal_emit_by_name(focus, "activate");
      }
    } else if (GTK_IS_TEXT_VIEW(focus)) {
      GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(focus));
      std::string inserted = line;
      if (newline < text.size()) {
        inserted += '\n';
      }
      gtk_text_buffer_insert_interactive_at_cursor(
          buffer, inserted.c_str(), static_cast<int>(inserted.size()), TRUE);
    }
    start = newline + 1;
  }
}

constexpr guint kScreenshotRetryMs = 100;

gboolean saveScreenshot(gpointer data) {
  GtkWidget* surfaceView = GTK_WIDGET(data);
  const int width = gtk_widget_get_width(surfaceView);
  const int height = gtk_widget_get_height(surfaceView);

  GdkPaintable* paintable = gtk_widget_paintable_new(surfaceView);
  GtkSnapshot* snapshot = gtk_snapshot_new();
  gdk_paintable_snapshot(paintable, snapshot, width, height);
  g_object_unref(paintable);
  GskRenderNode* node = gtk_snapshot_free_to_node(snapshot);
  if (node == nullptr) {
    // The window has not been drawn yet, as can happen on a busy system.
    std::cerr << "RNGTK_SCREENSHOT: nothing drawn yet, trying again\n";
    g_timeout_add(kScreenshotRetryMs, saveScreenshot, surfaceView);
    return G_SOURCE_REMOVE;
  }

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

  gtk_window_close(GTK_WINDOW(gtk_widget_get_root(surfaceView)));
  return G_SOURCE_REMOVE;
}

void onActivate(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);

  GtkWidget* window = gtk_application_window_new(application);
  gtk_window_set_title(GTK_WINDOW(window), host->options.appName.c_str());
  gtk_window_set_default_size(
      GTK_WINDOW(window), kDefaultWindowWidth, kDefaultWindowHeight);

  auto contextContainer = createContextContainer();
  host->mountingManager =
      std::make_shared<rngtk::GtkMountingManager>(contextContainer);
  host->runLoopObserverManager = std::make_shared<RunLoopObserverManager>();
  host->reactHost = createReactHost(
      host->options,
      contextContainer,
      host->mountingManager,
      host->runLoopObserverManager);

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
  host->pointerHandler = std::make_unique<rngtk::SurfacePointerHandler>(
      surfaceView,
      [weakMountingManager = std::weak_ptr(host->mountingManager)](
          Point point) -> std::vector<rngtk::PointerTarget> {
        if (auto mountingManager = weakMountingManager.lock()) {
          return mountingManager->findPointerTargets(kSurfaceId, point);
        }
        return {};
      });

  const auto& options = host->options;
  if (!host->reactHost->loadScript(options.bundlePath, options.entry)) {
    if (options.devServer) {
      std::cerr << "Could not load the app from Metro at "
                << options.devServer->host << ':' << options.devServer->port;
      if (!options.bundlePath.empty()) {
        std::cerr << ", or from " << options.bundlePath;
      }
      std::cerr << ". Start Metro with `yarn start`.\n";
    } else {
      std::cerr << "Could not load " << options.bundlePath << '\n';
    }
    host->loadFailed = true;
    g_application_quit(G_APPLICATION(application));
    return;
  }
  // Starts at the default window size; the window reports its real size once
  // it is shown.
  host->reactHost->startSurface(
      kSurfaceId,
      options.appName,
      folly::dynamic::object(),
      layoutConstraintsForSize(kDefaultWindowWidth, kDefaultWindowHeight),
      layoutContextForWidget(window));

  gtk_widget_add_tick_callback(
      window, onTick, host->runLoopObserverManager.get(), nullptr);
  gtk_window_present(GTK_WINDOW(window));

  guint lastInput = 0;
  if (const char* text = g_getenv("RNGTK_TYPE")) {
    lastInput = kClickDelayMs;
    runAfter(lastInput, [window, text = std::string(text)] {
      typeText(window, text);
    });
  }
  if (const char* points = g_getenv("RNGTK_HOVER")) {
    lastInput = scheduleHovers(
        host,
        points,
        lastInput == 0 ? kClickDelayMs : lastInput + kTimeBetweenClicksMs);
  }
  if (const char* clicks = g_getenv("RNGTK_CLICK")) {
    lastInput = scheduleClicks(
        host,
        clicks,
        lastInput == 0 ? kClickDelayMs : lastInput + kTimeBetweenClicksMs);
  }
  if (g_getenv("RNGTK_SCREENSHOT") != nullptr) {
    const char* delay = g_getenv("RNGTK_SCREENSHOT_DELAY");
    g_timeout_add(
        delay != nullptr
            ? static_cast<guint>(std::strtoul(delay, nullptr, 10))
            : std::max(kScreenshotDelayMs, lastInput + kSettleTimeMs),
        saveScreenshot,
        surfaceView);
  }
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  host->touchHandler.reset();
  host->pointerHandler.reset();
  if (host->reactHost) {
    host->reactHost->stopAllSurfaces();
    host->reactHost.reset();
  }
  host->mountingManager.reset();
}

// Parses the command line, or prints why it cannot.
std::optional<Options> parseOptions(int argc, char** argv) {
  gchar* bundle = nullptr;
  gchar* devServer = nullptr;
  gchar* entry = nullptr;
  GOptionEntry entries[] = {
      {"bundle",
       0,
       0,
       G_OPTION_ARG_FILENAME,
       &bundle,
       "Load the app from this bundle file instead of Metro",
       "FILE"},
      {"dev-server",
       0,
       0,
       G_OPTION_ARG_STRING,
       &devServer,
       "Load the app from Metro at this address (default: localhost:8081)",
       "HOST:PORT"},
      {"entry",
       0,
       0,
       G_OPTION_ARG_STRING,
       &entry,
       "The entry file Metro bundles, without extension (default: index)",
       "PATH"},
      // Ends the list. G_OPTION_ENTRY_NULL does not compile as C++.
      {}};
  GOptionContext* context =
      g_option_context_new("APP-NAME - run a React Native app with GTK");
  g_option_context_set_summary(
      context,
      "Loads the app from Metro, with reload, Fast Refresh and the debugger, "
      "unless --bundle is given. With both --bundle and --dev-server, the "
      "bundle is the fallback when Metro is not running.");
  g_option_context_add_main_entries(context, entries, nullptr);

  std::optional<Options> options;
  GError* error = nullptr;
  if (!g_option_context_parse(context, &argc, &argv, &error)) {
    std::cerr << error->message << '\n';
    g_error_free(error);
  } else if (argc != 2) {
    gchar* help = g_option_context_get_help(context, TRUE, nullptr);
    std::cerr << help;
    g_free(help);
  } else {
    options = Options{
        .appName = argv[1],
        .bundlePath = bundle != nullptr ? bundle : "",
        .entry = entry != nullptr ? entry : "index"};
    if (devServer != nullptr || bundle == nullptr) {
      const std::string address = devServer != nullptr ? devServer : "localhost:8081";
      const auto separator = address.rfind(':');
      const auto port = separator == std::string::npos
          ? 0
          : std::strtoul(address.c_str() + separator + 1, nullptr, 10);
      if (port == 0 || port > 65535) {
        std::cerr << "--dev-server must be HOST:PORT, not " << address << '\n';
        options.reset();
      } else {
        options->devServer = DevServer{
            .host = address.substr(0, separator),
            .port = static_cast<uint32_t>(port)};
      }
    }
  }
  g_free(bundle);
  g_free(devServer);
  g_free(entry);
  g_option_context_free(context);
  return options;
}

} // namespace

int main(int argc, char** argv) {
  auto options = parseOptions(argc, argv);
  if (!options) {
    return 2;
  }
  // Before anything reads a flag.
  ReactNativeFeatureFlags::override(std::make_unique<FeatureFlags>());

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  Host host{.options = std::move(*options)};
  // The application ID will come from the app's configuration.
  GtkApplication* app = gtk_application_new(nullptr, G_APPLICATION_DEFAULT_FLAGS);
  g_signal_connect(app, "activate", G_CALLBACK(onActivate), &host);
  g_signal_connect(app, "shutdown", G_CALLBACK(onShutdown), &host);
  // Only the program name: GApplication would treat the rest as files to open.
  int status = g_application_run(G_APPLICATION(app), 1, argv);
  g_object_unref(app);
  return host.loadFailed ? 1 : status;
}
