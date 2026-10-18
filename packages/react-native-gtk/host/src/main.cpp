#include "DevelopmentAids.h"
#include "GtkMountingManager.h"
#include "ImageLoader.h"
#include "MainThread.h"
#include "PlatformConstantsModule.h"
#include "SurfacePointerHandler.h"
#include "SurfaceTouchHandler.h"

#include <React/FeatureFlags.h>
#include <folly/dynamic.h>
#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/devsupport/SourceCodeModule.h>
#include <react/http/IHttpClient.h>
#include <react/http/IWebSocketClient.h>
#include <react/io/ImageLoaderModule.h>
#include <react/logging/DefaultLogger.h>
#include <react/logging/DefaultOnJsErrorHandler.h>
#include <react/renderer/components/switch/GtkSwitchSize.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/runtime/ReactHost.h>
#include <react/utils/ContextContainer.h>
#include <react/utils/RunLoopObserverManager.h>

#include <cstdlib>
#include <iostream>
#include <memory>
#include <optional>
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
  GtkWidget* window{nullptr};
  GtkWidget* surfaceView{nullptr};
  std::shared_ptr<rngtk::ImageLoader> imageLoader;
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<RunLoopObserverManager> runLoopObserverManager;
  guint mainLoopObserverId{0};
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

std::shared_ptr<const ContextContainer> createContextContainer(
    const std::shared_ptr<rngtk::ImageLoader>& imageLoader) {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(HttpClientFactoryKey, getHttpClientFactory());
  contextContainer->insert(
      WebSocketClientFactoryKey, getWebSocketClientFactory());
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());
  contextContainer->insert(
      GtkImageLoaderKey, std::shared_ptr<GtkImageLoader>(imageLoader));
  return contextContainer;
}

std::unique_ptr<ReactHost> createReactHost(
    const Options& options,
    const std::shared_ptr<rngtk::ImageLoader>& imageLoader,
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

  // React Native finds bundled assets next to the script it reports.
  // ReactCxxPlatform reports none for a bundle file, unlike iOS and Android.
  std::string bundleUri;
  if (!options.devServer) {
    gchar* path = g_canonicalize_filename(options.bundlePath.c_str(), nullptr);
    gchar* uri = g_filename_to_uri(path, nullptr, nullptr);
    bundleUri = uri != nullptr ? uri : "";
    g_free(uri);
    g_free(path);
  }

  // Consulted before ReactCxxPlatform's own modules.
  TurboModuleProviders turboModuleProviders{
      [weakImageLoader = std::weak_ptr<IImageLoader>(imageLoader),
       bundleUri = std::move(bundleUri)](
          const std::string& name,
          const std::shared_ptr<CallInvoker>& jsInvoker)
          -> std::shared_ptr<TurboModule> {
        if (name == rngtk::PlatformConstantsModule::kModuleName) {
          return std::make_shared<rngtk::PlatformConstantsModule>(jsInvoker);
        }
        if (name == SourceCodeModule::kModuleName && !bundleUri.empty()) {
          return std::make_shared<SourceCodeModule>(jsInvoker, bundleUri);
        }
        // ReactCxxPlatform's, with the host's loader for Image.getSize,
        // prefetch and queryCache.
        if (name == ImageLoaderModule::kModuleName) {
          return std::make_shared<ImageLoaderModule>(
              jsInvoker, weakImageLoader);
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

// React Native rounds layout to device pixels. Only the window's surface knows
// a fractional scale; the widget's scale factor rounds it up.
LayoutContext layoutContextForWindow(GtkWidget* window) {
  GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(window));
  return LayoutContext{
      .pointScaleFactor = static_cast<Float>(
          surface != nullptr ? gdk_surface_get_scale(surface)
                             : gtk_widget_get_scale_factor(window))};
}

void layOutSurface(Host* host, int width, int height) {
  if (host->reactHost) {
    host->reactHost->setSurfaceConstraints(
        kSurfaceId,
        layoutConstraintsForSize(width, height),
        layoutContextForWindow(host->window));
  }
}

void onSurfaceScaleChanged(
    GdkSurface* /*surface*/,
    GParamSpec* /*property*/,
    gpointer data) {
  auto* host = static_cast<Host*>(data);
  layOutSurface(
      host,
      gtk_widget_get_width(host->surfaceView),
      gtk_widget_get_height(host->surfaceView));
}

void onWindowRealized(GtkWidget* window, gpointer host) {
  // The scale changes when the window moves to another monitor.
  g_signal_connect(
      gtk_native_get_surface(GTK_NATIVE(window)),
      "notify::scale",
      G_CALLBACK(onSurfaceScaleChanged),
      host);
}

// The natural size of a GtkSwitch, which every Switch takes.
Size gtkSwitchSize() {
  GtkWidget* widget = g_object_ref_sink(gtk_switch_new());
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      widget,
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      nullptr,
      &width,
      nullptr,
      nullptr);
  gtk_widget_measure(
      widget,
      GTK_ORIENTATION_VERTICAL,
      width,
      nullptr,
      &height,
      nullptr,
      nullptr);
  g_object_unref(widget);
  return {
      .width = static_cast<Float>(width), .height = static_cast<Float>(height)};
}

void onActivate(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);
  setGtkSwitchSize(gtkSwitchSize());

  host->window = gtk_application_window_new(application);
  GtkWindow* window = GTK_WINDOW(host->window);
  gtk_window_set_title(window, host->options.appName.c_str());
  gtk_window_set_default_size(
      window, kDefaultWindowWidth, kDefaultWindowHeight);
  g_signal_connect(host->window, "realize", G_CALLBACK(onWindowRealized), host);

  host->imageLoader =
      std::make_shared<rngtk::ImageLoader>(getHttpClientFactory());
  auto contextContainer = createContextContainer(host->imageLoader);
  host->mountingManager =
      std::make_shared<rngtk::GtkMountingManager>(contextContainer);
  host->runLoopObserverManager = std::make_shared<RunLoopObserverManager>();
  host->reactHost = createReactHost(
      host->options,
      host->imageLoader,
      contextContainer,
      host->mountingManager,
      host->runLoopObserverManager);

  host->surfaceView = host->mountingManager->createSurfaceView(
      kSurfaceId,
      [host](int width, int height) { layOutSurface(host, width, height); });
  gtk_window_set_child(window, host->surfaceView);
  const auto findTarget =
      [weakMountingManager = std::weak_ptr(host->mountingManager)](
          Point point) -> std::optional<rngtk::TouchTarget> {
    if (auto mountingManager = weakMountingManager.lock()) {
      return mountingManager->findTouchTarget(kSurfaceId, point);
    }
    return std::nullopt;
  };
  host->touchHandler = std::make_unique<rngtk::SurfaceTouchHandler>(
      host->surfaceView, findTarget);
  host->pointerHandler = std::make_unique<rngtk::SurfacePointerHandler>(
      host->surfaceView, findTarget);

  const auto& options = host->options;
  if (!host->reactHost->loadScript(options.bundlePath, options.entry)) {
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
      layoutContextForWindow(host->window));

  // React Native delivers the events of each main loop iteration to
  // JavaScript, as iOS does from its run loop.
  host->mainLoopObserverId = rngtk::observeMainLoop(
      [runLoopObserverManager = host->runLoopObserverManager] {
        runLoopObserverManager->onRender();
      });
  gtk_window_present(window);

  rngtk::startDevelopmentAids(
      window, host->surfaceView, *host->touchHandler, *host->pointerHandler);
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  if (host->mainLoopObserverId != 0) {
    g_source_remove(host->mainLoopObserverId);
  }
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
      const std::string address =
          devServer != nullptr ? devServer : "localhost:8081";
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
  GtkApplication* app =
      gtk_application_new(nullptr, G_APPLICATION_DEFAULT_FLAGS);
  g_signal_connect(app, "activate", G_CALLBACK(onActivate), &host);
  g_signal_connect(app, "shutdown", G_CALLBACK(onShutdown), &host);
  // Only the program name: GApplication would treat the rest as files to open.
  int status = g_application_run(G_APPLICATION(app), 1, argv);
  g_object_unref(app);
  return host.loadFailed ? 1 : status;
}
