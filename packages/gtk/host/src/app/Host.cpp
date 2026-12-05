#include <rngtk/Host.h>

#include "CorePackage.h"
#include "app/AppDirectories.h"
#include "app/AppWindow.h"
#include "app/BackgroundTasks.h"
#include "app/OpenedUrls.h"
#include "app/Options.h"
#include "app/Packages.h"
#include "app/ScreenReaderStatus.h"
#include "app/WindowState.h"
#include "blob/BlobStore.h"
#include "components/GtkTheme.h"
#include "devsupport/DevSupportManager.h"
#include "images/ImageLoader.h"
#include "modules/AlertModule.h"
#include "modules/AnimatedModule.h"
#include "modules/AppearanceModule.h"
#include "modules/GtkWindowModule.h"
#include "mounting/GtkMountingManager.h"
#include "network/NetworkThread.h"
#include "runtime/ReactHost.h"
#include "runtime/ReactSurface.h"

#include <glog/logging.h>
#include <gtk/gtk.h>
#include <pango/pangocairo.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/utils/ContextContainer.h>

#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace {

using namespace facebook::react;

// The app's surface. React Native's root tags end in 1, apart from its views'
// tags.
constexpr SurfaceId kSurfaceId = 1;

struct Host {
  // The app's name, its bundle file and the entry file Metro bundles, which
  // the command line can replace in development builds.
  std::string defaultAppName;
  std::string defaultBundle;
  std::string defaultEntry;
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
  // What the app waits for before it ends, as its window has closed, while
  // the host holds the application.
  std::unique_ptr<rngtk::BackgroundTasksWait> closing;
  // JavaScript asked the app to end: once its window has closed, it does,
  // even while a package holds it.
  bool quitting{false};
  // What the app waits for before the session ends, as at logout, while the
  // host inhibits its end.
  std::unique_ptr<rngtk::BackgroundTasksWait> sessionEnding;
  std::shared_ptr<rngtk::WindowState> windowState{
      std::make_shared<rngtk::WindowState>()};
  // The files and URLs the app is opened with, which Linking gives.
  std::shared_ptr<rngtk::OpenedUrls> openedUrls{
      std::make_shared<rngtk::OpenedUrls>()};
  std::unique_ptr<rngtk::AppWindow> window;
  std::unique_ptr<rngtk::ScreenReaderStatus> screenReaderStatus;
  // JavaScript's Blobs, which networking, WebSockets and images share.
  std::shared_ptr<rngtk::BlobStore> blobs{std::make_shared<rngtk::BlobStore>()};
  std::shared_ptr<rngtk::ImageLoader> imageLoader;
  std::shared_ptr<rngtk::GtkMountingManager> mountingManager;
  std::shared_ptr<rngtk::ReactHost> reactHost;
  // The app's surface, which the window shows.
  std::shared_ptr<rngtk::ReactSurface> surface;
  // What the React host does differently while developing.
  std::shared_ptr<rngtk::DevSupportManager> devSupport;
};

void printLoadError(const Host& host) {
  const auto& bundlePath = host.options.bundlePath;
  if (auto devServer = host.devSupport->devServerAddress()) {
    std::cerr << "Could not load the app from Metro at " << *devServer;
    if (!bundlePath.empty()) {
      std::cerr << ", or from " << bundlePath;
    }
    std::cerr << ". Start Metro with `react-native start`.\n";
    return;
  }
  std::cerr << "Could not load " << bundlePath << '\n';
}

// Reads what the command line asks for, in every instance, before
// GApplication registers it: a second instance of an app with an application
// ID then activates the first, and exits.
gint onHandleLocalOptions(
    GApplication* /*application*/,
    GVariantDict* dictionary,
    gpointer data) {
  auto* host = static_cast<Host*>(data);
  auto options = rngtk::readOptions(
      dictionary,
      host->defaultAppName,
      host->defaultBundle,
      host->defaultEntry);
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

// The window closes as an app goes to the background on Android and iOS
// before it ends: it hides, which AppState reports, and leaves the
// application, which the host holds until the app has done what it does
// then (BackgroundTasksWait). The app then ends, unless a package holds it to
// run on.
gboolean onCloseRequest(GtkWindow* window, gpointer data) {
  auto* host = static_cast<Host*>(data);
  GtkApplication* application = gtk_window_get_application(window);
  if (application == nullptr) {
    return TRUE;
  }
  gtk_widget_set_visible(GTK_WIDGET(window), FALSE);
  g_application_hold(G_APPLICATION(application));
  gtk_window_set_application(window, nullptr);
  host->closing = std::make_unique<rngtk::BackgroundTasksWait>(
      host->reactHost->jsInvoker(), [host, application] {
        host->closing.reset();
        g_application_release(G_APPLICATION(application));
        if (host->quitting) {
          g_application_quit(G_APPLICATION(application));
        }
      });
  return TRUE;
}

// Ends the app as JavaScript asks (GtkWindowModule::quit): its window closes
// as it does from its close button, then the app ends.
void quit(Host* host) {
  host->quitting = true;
  GtkWindow* window = host->window->window();
  if (gtk_window_get_application(window) != nullptr) {
    gtk_window_close(window);
  } else if (!host->closing) {
    // Closed already, and done with what it does then.
    g_application_quit(g_application_get_default());
  }
}

// The session is about to end, as at logout: the app goes to the background,
// as it does before it ends, and holds the session's end off, as GTK has
// apps do, until it has done what it does then (BackgroundTasksWait). It
// comes back if the session goes on. GTK ends the app as the session ends.
void onQueryEnd(GtkApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);
  if (!host->window || host->sessionEnding) {
    return;
  }
  const guint inhibition = gtk_application_inhibit(
      application, nullptr, GTK_APPLICATION_INHIBIT_LOGOUT, nullptr);
  host->window->setEnding(true);
  host->sessionEnding = std::make_unique<rngtk::BackgroundTasksWait>(
      host->reactHost->jsInvoker(), [host, application, inhibition] {
        host->sessionEnding.reset();
        host->window->setEnding(false);
        if (inhibition != 0) {
          gtk_application_uninhibit(application, inhibition);
        }
      });
}

// Sets up what the application has whatever its windows, in the primary
// instance only, as GTK apps do in startup.
void onStartup(GApplication* application, gpointer data) {
  auto* host = static_cast<Host*>(data);
  // The name the desktop shows for the app, as in its notifications, and
  // assistive technologies read.
  g_set_application_name(host->title.c_str());
  // The app's directories are named by its application ID, or its name.
  const char* applicationId = g_application_get_application_id(application);
  rngtk::setAppDirectoryName(
      applicationId != nullptr ? applicationId : host->options.appName);
  g_autofree gchar* cookies = g_build_filename(
      rngtk::appDataDirectory().c_str(), "cookies.sqlite", nullptr);
  rngtk::NetworkThread::keepCookiesIn(cookies);
}

// The family of GTK's interface font, for text that sets no fontFamily.
std::string interfaceFontFamily() {
  g_autofree gchar* fontName = nullptr;
  g_object_get(gtk_settings_get_default(), "gtk-font-name", &fontName, nullptr);
  g_autoptr(PangoFontDescription) description =
      pango_font_description_from_string(fontName != nullptr ? fontName : "");
  const char* family = pango_font_description_get_family(description);
  return family != nullptr ? family : "Sans";
}

// How GTK renders the window's text, from the Pango context it sets up for
// the window as for each widget, which GTK's settings decide.
FontRendering windowFontRendering(GtkWindow* window) {
  PangoContext* context = gtk_widget_get_pango_context(GTK_WIDGET(window));
  const cairo_font_options_t* options =
      pango_cairo_context_get_font_options(context);
  return {
      .options = options != nullptr
          ? std::shared_ptr<const cairo_font_options_t>(
                cairo_font_options_copy(options), cairo_font_options_destroy)
          : nullptr,
      .roundGlyphPositions =
          pango_context_get_round_glyph_positions(context) != FALSE,
  };
}

// What the host shares with React Native's C++ and with the core package's
// components and modules (CorePackage), as React Native's platforms share
// theirs: the default font and how text renders, the image loader, the window's
// state and the window, the Blobs, ending the app, what it is opened with, and
// the application's color scheme and alert hooks. The mounting manager, which
// is created with it, adds itself.
std::shared_ptr<const ContextContainer> createContextContainer(Host& host) {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(DefaultFontFamilyKey, interfaceFontFamily());
  contextContainer->insert(
      FontRenderingKey, windowFontRendering(host.window->window()));
  contextContainer->insert(
      GtkImageLoaderKey, std::shared_ptr<GtkImageLoader>(host.imageLoader));
  contextContainer->insert(
      rngtk::ImageLoader::kContextContainerKey, host.imageLoader);
  contextContainer->insert(
      rngtk::WindowState::kContextContainerKey,
      std::shared_ptr<const rngtk::WindowState>(host.windowState));
  contextContainer->insert(
      rngtk::kAnimationWidgetKey, GTK_WIDGET(host.window->window()));
  contextContainer->insert(
      rngtk::GtkWindowModule::kWindowKey, host.window->window());
  contextContainer->insert(
      rngtk::GtkWindowModule::kQuitKey,
      std::function<void()>([host = &host] { quit(host); }));
  contextContainer->insert(rngtk::BlobStore::kContextContainerKey, host.blobs);
  contextContainer->insert(
      rngtk::OpenedUrls::kContextContainerKey, host.openedUrls);
  contextContainer->insert(
      rngtk::AppearanceModule::kSetColorSchemeKey, host.config.setColorScheme);
  contextContainer->insert(
      rngtk::AlertModule::kShowAlertKey, host.config.showAlert);
  return contextContainer;
}

// Shows the app, as it is activated or opened with files and URLs.
void show(Host* host, GtkApplication* application) {
  // Launched again, with an application ID: the running app shows its
  // window, even one that has closed while the app ends, which then goes on,
  // even if JavaScript had quit it.
  if (host->window) {
    GtkWindow* window = host->window->window();
    if (gtk_window_get_application(window) == nullptr) {
      gtk_window_set_application(window, application);
      host->quitting = false;
      if (host->closing) {
        host->closing.reset();
        g_application_release(G_APPLICATION(application));
      }
    }
    gtk_window_present(window);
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
  host->devSupport = rngtk::createDevSupportManager({
      .options = options,
      .title = host->title,
      .window = *host->window,
      .mountingManager = host->mountingManager,
      .windowState = host->windowState,
      .imageLoader = host->imageLoader,
  });
  host->reactHost = std::make_shared<rngtk::ReactHost>(rngtk::ReactHost::Config{
      .options = options,
      .contextContainer = contextContainer,
      .mountingManager = host->mountingManager,
      .packages = host->packages,
      .devSupport = host->devSupport});
  host->devSupport->attach(host->reactHost);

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
      printLoadError(*host);
      host->loadFailed = true;
      g_application_quit(G_APPLICATION(application));
      return;
    }
    host->devSupport->onAppLoaded(*host->surface);
  });
  if (host->loadFailed) {
    return;
  }
  g_signal_connect(
      host->window->window(),
      "close-request",
      G_CALLBACK(onCloseRequest),
      host);
  // Once the window shows, whose real size then reaches the surface before
  // React's first commit, rather than during it.
  g_signal_connect(
      host->window->window(),
      "map",
      G_CALLBACK(+[](GtkWidget* /*window*/, gpointer data) {
        static_cast<Host*>(data)->surface->start();
      }),
      host);
  gtk_window_present(host->window->window());
}

void onActivate(GtkApplication* application, gpointer data) {
  show(static_cast<Host*>(data), application);
}

// Opened with files and URIs, from the command line or the desktop: the app
// shows, as when it is activated, and Linking gives each URI, its initial URL
// first if the app launches with them. GLib gives a URI with a scheme it
// doesn't know as it is, and a path as a file:// URI.
void onOpen(
    GtkApplication* application,
    GFile** files,
    gint fileCount,
    const gchar* /*hint*/,
    gpointer data) {
  auto* host = static_cast<Host*>(data);
  std::vector<std::string> urls;
  urls.reserve(fileCount);
  for (gint index = 0; index < fileCount; ++index) {
    g_autofree gchar* uri = g_file_get_uri(files[index]);
    urls.emplace_back(uri);
  }
  host->openedUrls->open(std::move(urls), !host->window);
  show(host, application);
}

void onShutdown(GApplication* /*application*/, gpointer data) {
  auto* host = static_cast<Host*>(data);
  host->closing.reset();
  host->sessionEnding.reset();
  // Stops the surfaces and the React instance, whose JavaScript then runs no
  // more. LogBox hides as it goes.
  host->reactHost.reset();
  host->surface.reset();
  host->devSupport.reset();
  host->mountingManager.reset();
  host->window.reset();
}

// `bundle`, relative to the executable's directory, whether it exists or not,
// or empty for none.
std::string bundlePath(const std::string& bundle) {
  if (bundle.empty()) {
    return "";
  }
  g_autofree gchar* executable = g_file_read_link("/proc/self/exe", nullptr);
  if (executable == nullptr) {
    return "";
  }
  g_autofree gchar* directory = g_path_get_dirname(executable);
  g_autofree gchar* path = g_build_filename(directory, bundle.c_str(), nullptr);
  g_autofree gchar* canonical = g_canonicalize_filename(path, nullptr);
  return canonical;
}

} // namespace

namespace rngtk {

namespace {

// Runs the app: its exit status.
int runApplication(int argc, char** argv, App app) {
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
  setAppTheme(config->theme);
  overrideFeatureFlags();

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  Host host{
      .defaultAppName = std::move(app.name),
      .defaultBundle = bundlePath(app.bundle),
      .defaultEntry = app.entry.empty() ? "index" : std::move(app.entry),
      .title = std::move(app.title),
      .windowSize = app.windowSize,
      .minimumWindowSize = app.minimumWindowSize,
      .packages = std::move(app.packages),
      .config = std::move(*config)};
  g_autoptr(GtkApplication) application = GTK_APPLICATION(g_object_new(
      host.config.applicationType,
      "application-id",
      app.applicationId.empty() ? nullptr : app.applicationId.c_str(),
      "flags",
      G_APPLICATION_HANDLES_OPEN,
      nullptr));
  if (!app.version.empty()) {
    g_application_set_version(G_APPLICATION(application), app.version.c_str());
  }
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
  g_signal_connect(application, "open", G_CALLBACK(onOpen), &host);
  g_signal_connect(application, "query-end", G_CALLBACK(onQueryEnd), &host);
  g_signal_connect(application, "shutdown", G_CALLBACK(onShutdown), &host);
  // After the host's handlers, so a package's shutdown comes once React Native
  // has stopped.
  for (const auto& package : host.packages) {
    package->applicationCreated(application);
  }
  int status = g_application_run(G_APPLICATION(application), argc, argv);
  return host.loadFailed ? 1 : status;
}

} // namespace

void runHost(int argc, char** argv, App app) {
  const int status = runApplication(argc, argv, std::move(app));
  // What is left of the React instance goes with the process, its JavaScript
  // threads stopping as they may: the process ends without destroying the
  // static objects they may still use, as exit would. Only what is written
  // waits.
  std::fflush(nullptr);
  std::quick_exit(status);
}

} // namespace rngtk
