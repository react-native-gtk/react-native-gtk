#include "app/Application.h"

#include "app/AppDirectories.h"
#include "app/AppWindow.h"
#include "app/BackgroundTasks.h"
#include "app/DesktopSettings.h"
#include "app/GtkSettingsWatch.h"
#include "app/HostContext.h"
#include "app/OpenedUrls.h"
#include "app/ScreenReaderStatus.h"
#include "app/WindowState.h"
#include "blob/BlobStore.h"
#include "devsupport/DevSupportManager.h"
#include "images/ImageLoader.h"
#include "mounting/GtkMountingManager.h"
#include "network/NetworkThread.h"
#include "runtime/ReactHost.h"
#include "runtime/ReactSurface.h"

#include <iostream>
#include <utility>

namespace rngtk {

namespace {

// The app's surface. React Native's root tags end in 1, apart from its views'
// tags.
constexpr facebook::react::SurfaceId kSurfaceId = 1;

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

Application::Application(App app, ApplicationConfig config)
    : application_(GTK_APPLICATION(g_object_new(
          config.applicationType,
          "application-id",
          app.applicationId.empty() ? nullptr : app.applicationId.c_str(),
          "flags",
          G_APPLICATION_HANDLES_OPEN,
          nullptr))),
      defaultAppName_(std::move(app.name)),
      defaultBundle_(bundlePath(app.bundle)),
      defaultEntry_(app.entry.empty() ? "index" : std::move(app.entry)),
      title_(std::move(app.title)),
      windowSize_(app.windowSize),
      minimumWindowSize_(app.minimumWindowSize),
      packages_(std::move(app.packages)),
      config_(std::move(config)),
      desktopSettings_(std::make_shared<DesktopSettings>()),
      windowState_(std::make_shared<WindowState>()),
      openedUrls_(std::make_shared<OpenedUrls>()),
      blobs_(std::make_shared<BlobStore>()) {
  if (!app.version.empty()) {
    g_application_set_version(G_APPLICATION(application_), app.version.c_str());
  }
  // GApplication parses the whole command line, with its own options, such
  // as D-Bus activation's, and the host's.
  addOptions(G_APPLICATION(application_), defaultAppName_, defaultBundle_);
  g_signal_connect(
      application_,
      "handle-local-options",
      G_CALLBACK(onHandleLocalOptions),
      this);
  g_signal_connect(application_, "startup", G_CALLBACK(onStartup), this);
  g_signal_connect(application_, "activate", G_CALLBACK(onActivate), this);
  g_signal_connect(application_, "open", G_CALLBACK(onOpen), this);
  g_signal_connect(application_, "query-end", G_CALLBACK(onQueryEnd), this);
  g_signal_connect(application_, "shutdown", G_CALLBACK(onShutdown), this);
  // After the host's handlers, so a package's shutdown comes once React Native
  // has stopped.
  for (const auto& package : packages_) {
    package->applicationCreated(application_);
  }
}

Application::~Application() {
  g_signal_handlers_disconnect_by_data(application_, this);
  g_clear_object(&application_);
}

int Application::run(int argc, char** argv) {
  const int status = g_application_run(G_APPLICATION(application_), argc, argv);
  return loadFailed_ ? 1 : status;
}

void Application::printLoadError() const {
  const auto& bundlePath = options_.bundlePath;
  if (auto devServer = devSupport_->devServerAddress()) {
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
gint Application::onHandleLocalOptions(
    GApplication* /*application*/,
    GVariantDict* dictionary,
    gpointer self) {
  auto* app = static_cast<Application*>(self);
  auto options = readOptions(
      dictionary,
      app->defaultAppName_,
      app->defaultBundle_,
      app->defaultEntry_);
  if (!options) {
    return 1;
  }
  app->options_ = std::move(*options);
  if (app->title_.empty()) {
    app->title_ = app->options_.appName;
  }
  // GApplication goes on: it registers the application, then activates it.
  return -1;
}

// The window closes as an app goes to the background on Android and iOS
// before it ends: it hides, which AppState reports, and leaves the
// application, which the host holds until the app has done what it does
// then (BackgroundTasksWait). The app then ends, unless a package holds it to
// run on.
gboolean Application::onCloseRequest(GtkWindow* window, gpointer self) {
  auto* app = static_cast<Application*>(self);
  GtkApplication* application = gtk_window_get_application(window);
  if (application == nullptr) {
    return TRUE;
  }
  gtk_widget_set_visible(GTK_WIDGET(window), FALSE);
  g_application_hold(G_APPLICATION(application));
  gtk_window_set_application(window, nullptr);
  app->closing_ = std::make_unique<BackgroundTasksWait>(
      app->reactHost_->jsInvoker(), [app, application] {
        app->closing_.reset();
        g_application_release(G_APPLICATION(application));
        if (app->quitting_) {
          g_application_quit(G_APPLICATION(application));
        }
      });
  return TRUE;
}

// Its window closes as it does from its close button, then the app ends.
void Application::quit() {
  quitting_ = true;
  GtkWindow* window = window_->window();
  if (gtk_window_get_application(window) != nullptr) {
    gtk_window_close(window);
  } else if (!closing_) {
    // Closed already, and done with what it does then.
    g_application_quit(G_APPLICATION(application_));
  }
}

// The session is about to end, as at logout: the app goes to the background,
// as it does before it ends, and holds the session's end off, as GTK has
// apps do, until it has done what it does then (BackgroundTasksWait). It
// comes back if the session goes on. GTK ends the app as the session ends.
void Application::onQueryEnd(GtkApplication* application, gpointer self) {
  auto* app = static_cast<Application*>(self);
  if (!app->window_ || app->sessionEnding_) {
    return;
  }
  const guint inhibition = gtk_application_inhibit(
      application, nullptr, GTK_APPLICATION_INHIBIT_LOGOUT, nullptr);
  app->window_->setEnding(true);
  app->sessionEnding_ = std::make_unique<BackgroundTasksWait>(
      app->reactHost_->jsInvoker(), [app, application, inhibition] {
        app->sessionEnding_.reset();
        app->window_->setEnding(false);
        if (inhibition != 0) {
          gtk_application_uninhibit(application, inhibition);
        }
      });
}

// Sets up what the application has whatever its windows, in the primary
// instance only, as GTK apps do in startup.
void Application::onStartup(GApplication* application, gpointer self) {
  auto* app = static_cast<Application*>(self);
  // The name the desktop shows for the app, as in its notifications, and
  // assistive technologies read.
  g_set_application_name(app->title_.c_str());
  // The app's directories are named by its application ID, or its name.
  const char* applicationId = g_application_get_application_id(application);
  setAppDirectoryName(
      applicationId != nullptr ? applicationId : app->options_.appName);
  g_autofree gchar* cookies =
      g_build_filename(appDataDirectory().c_str(), "cookies.sqlite", nullptr);
  NetworkThread::keepCookiesIn(cookies);
}

// Creates the window the first time. Launched again, with an application ID,
// the running app shows its window, even one that has closed while the app
// ends, which then goes on, even if JavaScript had quit it.
void Application::show() {
  if (!window_) {
    createWindow();
    return;
  }
  GtkWindow* window = window_->window();
  if (gtk_window_get_application(window) == nullptr) {
    gtk_window_set_application(window, application_);
    quitting_ = false;
    if (closing_) {
      closing_.reset();
      g_application_release(G_APPLICATION(application_));
    }
  }
  gtk_window_present(window);
}

void Application::createWindow() {
  window_ = std::make_unique<AppWindow>(
      application_,
      title_,
      windowSize_,
      minimumWindowSize_,
      windowState_,
      config_.createWindow);
  // The desktop's settings, as the window's text renders.
  settingsWatch_ = std::make_unique<GtkSettingsWatch>(
      GTK_WIDGET(window_->window()), desktopSettings_);
  screenReaderStatus_ = std::make_unique<ScreenReaderStatus>(desktopSettings_);

  imageLoader_ = std::make_shared<ImageLoader>(blobs_);
  auto contextContainer = createContextContainer({
      .desktopSettings = desktopSettings_,
      .window = window_->window(),
      .windowState = windowState_,
      .imageLoader = imageLoader_,
      .blobs = blobs_,
      .openedUrls = openedUrls_,
      .quit = [this] { quit(); },
      .setColorScheme = config_.setColorScheme,
      .showAlert = config_.showAlert,
  });
  mountingManager_ =
      std::make_shared<GtkMountingManager>(contextContainer, packages_);
  contextContainer->insert(
      GtkMountingManager::kContextContainerKey,
      std::weak_ptr(mountingManager_));
  devSupport_ = createDevSupportManager({
      .options = options_,
      .title = title_,
      .window = *window_,
      .mountingManager = mountingManager_,
      .windowState = windowState_,
      .desktopSettings = desktopSettings_,
      .imageLoader = imageLoader_,
  });
  reactHost_ = std::make_shared<ReactHost>(ReactHost::Config{
      .options = options_,
      .contextContainer = contextContainer,
      .mountingManager = mountingManager_,
      .packages = packages_,
      .devSupport = devSupport_});
  devSupport_->attach(reactHost_);

  // The window's metrics follow its size.
  surface_ = ReactSurface::create(
      kSurfaceId,
      options_.appName,
      mountingManager_,
      windowState_,
      desktopSettings_,
      [window = window_.get()](int /*width*/, int /*height*/) {
        window->updateMetrics();
      });
  surface_->attach(reactHost_);
  window_->setSurfaceView(surface_->view());

  reactHost_->load([this](bool loaded) {
    if (!loaded) {
      printLoadError();
      loadFailed_ = true;
      g_application_quit(G_APPLICATION(application_));
      return;
    }
    devSupport_->onAppLoaded(*surface_);
  });
  if (loadFailed_) {
    return;
  }
  g_signal_connect(
      window_->window(), "close-request", G_CALLBACK(onCloseRequest), this);
  // Once the window shows, whose real size then reaches the surface before
  // React's first commit, rather than during it.
  g_signal_connect(
      window_->window(),
      "map",
      G_CALLBACK(+[](GtkWidget* /*window*/, gpointer self) {
        static_cast<Application*>(self)->surface_->start();
      }),
      this);
  gtk_window_present(window_->window());
}

void Application::onActivate(GtkApplication* /*application*/, gpointer self) {
  static_cast<Application*>(self)->show();
}

// Opened with files and URIs, from the command line or the desktop: the app
// shows, as when it is activated, and Linking gives each URI, its initial URL
// first if the app launches with them. GLib gives a URI with a scheme it
// doesn't know as it is, and a path as a file:// URI.
void Application::onOpen(
    GtkApplication* /*application*/,
    GFile** files,
    gint fileCount,
    const gchar* /*hint*/,
    gpointer self) {
  auto* app = static_cast<Application*>(self);
  std::vector<std::string> urls;
  urls.reserve(fileCount);
  for (gint index = 0; index < fileCount; ++index) {
    g_autofree gchar* uri = g_file_get_uri(files[index]);
    urls.emplace_back(uri);
  }
  app->openedUrls_->open(std::move(urls), !app->window_);
  app->show();
}

void Application::onShutdown(GApplication* /*application*/, gpointer self) {
  auto* app = static_cast<Application*>(self);
  app->closing_.reset();
  app->sessionEnding_.reset();
  // Stops the surfaces and the React instance, whose JavaScript then runs no
  // more. LogBox hides as it goes.
  app->reactHost_.reset();
  app->surface_.reset();
  app->devSupport_.reset();
  app->mountingManager_.reset();
  app->screenReaderStatus_.reset();
  app->settingsWatch_.reset();
  app->window_.reset();
}

} // namespace rngtk
