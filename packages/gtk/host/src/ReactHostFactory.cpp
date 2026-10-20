#include "ReactHostFactory.h"

#include "modules/AnimatedModuleProvider.h"
#include "modules/ModuleProviders.h"

#include <React/FeatureFlags.h>
#include <react/http/IHttpClient.h>
#include <react/http/IWebSocketClient.h>
#include <react/logging/DefaultLogger.h>
#include <react/logging/DefaultOnJsErrorHandler.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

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

} // namespace

void overrideFeatureFlags() {
  ReactNativeFeatureFlags::override(std::make_unique<FeatureFlags>());
}

std::shared_ptr<const ContextContainer> createContextContainer(
    const std::shared_ptr<ImageLoader>& imageLoader,
    const std::shared_ptr<const WindowState>& windowState) {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(HttpClientFactoryKey, getHttpClientFactory());
  contextContainer->insert(
      WebSocketClientFactoryKey, getWebSocketClientFactory());
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());
  contextContainer->insert(
      GtkImageLoaderKey, std::shared_ptr<GtkImageLoader>(imageLoader));
  contextContainer->insert(WindowState::kContextContainerKey, windowState);
  return contextContainer;
}

std::unique_ptr<ReactHost> createReactHost(
    const Options& options,
    std::shared_ptr<WindowState> windowState,
    const std::shared_ptr<ImageLoader>& imageLoader,
    std::shared_ptr<const ContextContainer> contextContainer,
    std::shared_ptr<GtkMountingManager> mountingManager,
    std::shared_ptr<RunLoopObserverManager> runLoopObserverManager,
    TurboModuleProvider packageModules,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme,
    GtkWindow* window,
    std::shared_ptr<IDevUIDelegate> devUI,
    std::shared_ptr<SurfaceDelegate> logBox) {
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

  // For the source code module, which tells React Native where the bundle's
  // assets are.
  std::string bundleUri;
  if (!options.devServer) {
    gchar* path = g_canonicalize_filename(options.bundlePath.c_str(), nullptr);
    gchar* uri = g_filename_to_uri(path, nullptr, nullptr);
    bundleUri = uri != nullptr ? uri : "";
    g_free(uri);
    g_free(path);
  }

  return std::make_unique<ReactHost>(
      std::move(config),
      std::move(mountingManager),
      std::move(runLoopObserverManager),
      std::move(contextContainer),
      getDefaultOnJsErrorFunc(),
      getDefaultLogger(),
      std::move(devUI),
      TurboModuleProviders{
          std::move(packageModules),
          createModuleProvider(
              std::move(windowState),
              imageLoader,
              std::move(bundleUri),
              std::move(setColorScheme)),
          createAnimatedModuleProvider(GTK_WIDGET(window))},
      std::move(logBox));
}

} // namespace rngtk
