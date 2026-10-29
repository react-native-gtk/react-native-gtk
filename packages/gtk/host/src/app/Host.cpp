#include <rngtk/Host.h>

#include "app/AppWindow.h"
#ifdef RNGTK_DEV
#include "devsupport/DevUI.h"
#include "devsupport/DevelopmentAids.h"
#endif
#include "CorePackage.h"
#include "app/Options.h"
#include "app/Packages.h"
#include "app/ScreenReaderStatus.h"
#include "app/WindowState.h"
#include "blob/BlobStore.h"
#include "images/ImageLoader.h"
#include "modules/AnimatedModule.h"
#include "modules/AppearanceModule.h"
#include "mounting/GtkMountingManager.h"
#include "network/NetworkThread.h"
#include "runtime/ReactHost.h"
#include "runtime/ReactSurface.h"

#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/utils/ContextContainer.h>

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

struct Host {
  // The app's name and bundle file, which the command line can replace in
  // development builds.
  std::string defaultAppName;
  std::string defaultBundle;
  // What the host runs, once GApplication has parsed the command line.
  rngtk::Options options;
  // The window's title, and the application's name (app.json's
  // displayName), or empty for the app's name. Then its size as it opens and
  // least size.
  std::string title;
  rngtk::WindowSize windowSize;
  rngtk::WindowSize minimumWindowSize;
  std::vector<std::unique_ptr<rngtk::Package>> packages;
  // What the packages changed, with the host's defaults for the rest.
  rngtk::ApplicationConfig config;
  bool loadFailed{false};
  std::shared_ptr<rngtk::WindowState> windowState{
      std::make_shared<rngtk::WindowState>()};
  std::unique_ptr<rngtk::AppWindow> window;
  std::unique_ptr<rngtk::ScreenReaderStatus> screenReaderStatus;
  // JavaScript's Blobs, which networking, WebSockets and images share.
  std::shared_ptr<rngtk::BlobStore> blobs{std::make_shared<rngtk::BlobStore>()};
  std::shared_ptr<rngtk::ImageLoader> imageLoader;
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<rngtk::ReactHost> reactHost;
  // The app's surface, which the window shows.
  std::shared_ptr<rngtk::ReactSurface> surface;
#ifdef RNGTK_DEV
  // LogBox's surface, over the app's, and what React Native shows while
  // developing.
  std::shared_ptr<rngtk::ReactSurface> logBox;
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
  host.logBox->start();
  gtk_widget_set_visible(host.logBox->view(), TRUE);
}

// Hides LogBox's surface, and stops it.
void hideLogBox(Host& host) {
  gtk_widget_set_visible(host.logBox->view(), FALSE);
  host.logBox->stop();
}

// Shows what React Native shows while developing, over the app's surface:
// LogBox, in a surface of its own, then the dev UI's banners. Call before
// React Native starts, which LogBox's surface runs on.
void startDevSupport(Host& host) {
  host.logBox = rngtk::ReactSurface::create(
      kLogBoxSurfaceId, "LogBox", host.mountingManager, host.windowState);
  gtk_widget_set_visible(host.logBox->view(), FALSE);
  host.window->addOverlay(host.logBox->view());

  const auto& devServer = host.options.devServer;
  host.devUI = rngtk::DevUI::create(
      *host.window,
      devServer ? devServer->host + ":" + std::to_string(devServer->port)
                : "Metro");
}
#endif

// Reads what the command line asks for, in every instance, before
// GApplication registers it: a second instance of an app with an application
// ID then activates the first, and exits.
gint onHandleLocalOptions(
    GApplication* /*application*/,
    GVariantDict* dictionary,
    gpointer data) {
  auto* host = static_cast<Host*>(data);
  auto options =
      rngtk::readOptions(dictionary, host->defaultAppName, host->defaultBundle);
  if (!options) {
    return 1;
  }
  host->options = std::move(*options);
  if (host->title.empty()) {
    host->title = host->options.appName;
  }
  // GApplication goes on: it registers the application, then activates it.
  return -1;
}

// Sets up what the application has whatever its windows, in the primary
// instance only, as GTK apps do in startup.
void onStartup(GApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);
  // The name the desktop shows for the app, as in its notifications, and
  // assistive technologies read.
  g_set_application_name(host->title.c_str());
  // In the app's data directory, named by its application ID, or its name.
  const char* applicationId = g_application_get_application_id(application);
  gchar* cookies = g_build_filename(
      g_get_user_data_dir(),
      applicationId != nullptr ? applicationId : host->options.appName.c_str(),
      "cookies.sqlite",
      nullptr);
  rngtk::NetworkThread::keepCookiesIn(cookies);
  g_free(cookies);
}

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

// What the host shares with React Native's C++ and with the core package's
// components and modules (CorePackage), as React Native's platforms share
// theirs: the default font, the image loader, the window's state and the
// window, the Blobs, and the application's color scheme hook. The mounting
// manager, which is created with it, adds itself.
std::shared_ptr<const ContextContainer> createContextContainer(
    const Host& host) {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());
  contextContainer->insert(
      GtkImageLoaderKey, std::shared_ptr<GtkImageLoader>(host.imageLoader));
  contextContainer->insert(
      rngtk::ImageLoader::kContextContainerKey, host.imageLoader);
  contextContainer->insert(
      rngtk::WindowState::kContextContainerKey,
      std::shared_ptr<const rngtk::WindowState>(host.windowState));
  contextContainer->insert(
      rngtk::kAnimationWidgetKey, GTK_WIDGET(host.window->window()));
  contextContainer->insert(rngtk::BlobStore::kContextContainerKey, host.blobs);
  contextContainer->insert(
      rngtk::AppearanceModule::kSetColorSchemeKey, host.config.setColorScheme);
  return contextContainer;
}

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
      application,
      host->title,
      host->windowSize,
      host->minimumWindowSize,
      host->windowState,
      host->config.createWindow);
  host->screenReaderStatus =
      std::make_unique<rngtk::ScreenReaderStatus>(host->windowState);

  host->imageLoader = std::make_shared<rngtk::ImageLoader>(host->blobs);
  auto contextContainer = createContextContainer(*host);
  host->mountingManager = std::make_shared<rngtk::GtkMountingManager>(
      contextContainer, host->packages);
  contextContainer->insert(
      rngtk::GtkMountingManager::kContextContainerKey,
      std::weak_ptr(host->mountingManager));
#ifdef RNGTK_DEV
  startDevSupport(*host);
#endif
  rngtk::ReactHost::Config reactHostConfig{
      .options = options,
      .contextContainer = contextContainer,
      .mountingManager = host->mountingManager,
      .packages = host->packages};
#ifdef RNGTK_DEV
  reactHostConfig.title = host->title;
  reactHostConfig.devUI = host->devUI;
  reactHostConfig.showLogBox = [host] { showLogBox(*host); };
  reactHostConfig.hideLogBox = [host] { hideLogBox(*host); };
#endif
  host->reactHost =
      std::make_shared<rngtk::ReactHost>(std::move(reactHostConfig));
#ifdef RNGTK_DEV
  host->logBox->attach(host->reactHost);
#endif

  // The window's metrics follow its size.
  host->surface = rngtk::ReactSurface::create(
      kSurfaceId,
      options.appName,
      host->mountingManager,
      host->windowState,
      [window = host->window.get()](int /*width*/, int /*height*/) {
        window->updateMetrics();
      });
  host->surface->attach(host->reactHost);
  host->window->setSurfaceView(host->surface->view());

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
        host->surface->view(),
        host->surface->touchHandler(),
        host->surface->pointerHandler());
#endif
  });
  if (host->loadFailed) {
    return;
  }
  // At the default window size; the window reports its real size once it is
  // shown.
  host->surface->start();
  gtk_window_present(host->window->window());
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  // Stops the surfaces and the React instance, whose JavaScript then runs no
  // more. LogBox hides as it goes.
  host->reactHost.reset();
  host->surface.reset();
#ifdef RNGTK_DEV
  host->logBox.reset();
  host->devUI.reset();
#endif
  host->mountingManager.reset();
  host->window.reset();
}

// `bundle`, relative to the executable's directory, whether it exists or not,
// or empty for none.
std::string bundlePath(const std::string& bundle) {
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
  std::string result = canonical;
  g_free(canonical);
  g_free(path);
  g_free(directory);
  g_free(executable);
  return result;
}

} // namespace

namespace rngtk {

int runHost(int argc, char** argv, App app) {
  if (!app.applicationId.empty() &&
      !g_application_id_is_valid(app.applicationId.c_str())) {
    std::cerr << app.applicationId << " is no valid application ID.\n";
    return 1;
  }
  // React Native's core components first, then the app's packages, which
  // may use them.
  app.packages.insert(app.packages.begin(), createCorePackage());
  auto config = configureApplication(app.packages);
  if (!config) {
    return 1;
  }
  overrideFeatureFlags();

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  Host host{
      .defaultAppName = std::move(app.name),
      .defaultBundle = bundlePath(app.bundle),
      .title = std::move(app.title),
      .windowSize = app.windowSize,
      .minimumWindowSize = app.minimumWindowSize,
      .packages = std::move(app.packages),
      .config = std::move(*config)};
  auto* application = GTK_APPLICATION(g_object_new(
      host.config.applicationType,
      "application-id",
      app.applicationId.empty() ? nullptr : app.applicationId.c_str(),
      "flags",
      G_APPLICATION_DEFAULT_FLAGS,
      nullptr));
  // GApplication parses the whole command line, with its own options, such
  // as D-Bus activation's, and the host's.
  addOptions(
      G_APPLICATION(application), host.defaultAppName, host.defaultBundle);
  g_signal_connect(
      application,
      "handle-local-options",
      G_CALLBACK(onHandleLocalOptions),
      &host);
  g_signal_connect(application, "startup", G_CALLBACK(onStartup), &host);
  g_signal_connect(application, "activate", G_CALLBACK(onActivate), &host);
  g_signal_connect(application, "shutdown", G_CALLBACK(onShutdown), &host);
  int status = g_application_run(G_APPLICATION(application), argc, argv);
  g_object_unref(application);
  return host.loadFailed ? 1 : status;
}

} // namespace rngtk
