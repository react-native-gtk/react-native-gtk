#include "app/Application.h"

#include "app/AppDirectories.h"
#include "app/AppWindow.h"
#include "app/BackgroundTasks.h"
#include "app/DesktopSettings.h"
#include "app/GtkSettingsWatch.h"
#include "app/HostContext.h"
#include "app/MemoryWarnings.h"
#include "app/OpenedUrls.h"
#include "app/ScreenReaderStatus.h"
#include "app/Windows.h"
#include "blob/BlobStore.h"
#include "devsupport/DevSupportManager.h"
#include "images/ImageLoader.h"
#include "modules/I18nUtil.h"
#include "mounting/GtkMountingManager.h"
#include "network/NetworkThread.h"
#include "runtime/ReactHost.h"
#include "runtime/ReactSurface.h"

#include <adwaita.h>

#include <algorithm>
#include <iostream>
#include <utility>

namespace rngtk {

namespace {

using facebook::react::SurfaceId;

// The main window's surface. React Native's root tags end in 1, apart from
// its views' tags.
constexpr SurfaceId kMainSurfaceId = 1;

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

// An AdwApplication, which initializes libadwaita as it starts up: its
// stylesheet, its style manager, and the desktop's accent color.
Application::Application(App app)
    : application_(GTK_APPLICATION(g_object_new(
          ADW_TYPE_APPLICATION,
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
      windowTitleBar_(app.windowTitleBar),
      newWindow_(std::move(app.newWindow)),
      packages_(std::move(app.packages)),
      desktopSettings_(std::make_shared<DesktopSettings>()),
      windows_(std::make_shared<Windows>()),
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
  if (app->newWindow_ && app->newWindow_->empty()) {
    app->newWindow_ = app->options_.appName;
  }
  // GApplication goes on: it registers the application, then activates it.
  return -1;
}

// A window closes as React Native's apps close a scene, unmounting its root
// component, unless it is the last, which closes as an app goes to the
// background on Android and iOS before it ends.
gboolean Application::onCloseRequest(GtkWindow* window, gpointer self) {
  auto* app = static_cast<Application*>(self);
  Window* closed = app->findWindow(window);
  if (closed == nullptr || closed->closing ||
      gtk_window_get_application(window) == nullptr) {
    return TRUE;
  }
  if (app->openCount() > 1) {
    app->closeWindow(*closed);
  } else {
    app->closeLastWindow(window);
  }
  return TRUE;
}

void Application::closeWindow(Window& window) {
  window.closing = true;
  gtk_widget_set_visible(GTK_WIDGET(window.appWindow->window()), FALSE);
  window.surface->stop();
  // Once the transaction that stopping committed has mounted.
  mountingManager_->removeSurfaceView(
      window.surface->surfaceId(),
      [this, surfaceId = window.surface->surfaceId()] {
        std::erase_if(opened_, [surfaceId](const Window& each) {
          return each.surface->surfaceId() == surfaceId;
        });
      });
}

// It hides, which AppState reports, and leaves the application, which the
// host holds until the app has done what it does then (BackgroundTasksWait).
// The app then ends, unless a package holds it to run on.
void Application::closeLastWindow(GtkWindow* window) {
  gtk_widget_set_visible(GTK_WIDGET(window), FALSE);
  g_application_hold(G_APPLICATION(application_));
  gtk_window_set_application(window, nullptr);
  closing_ =
      std::make_unique<BackgroundTasksWait>(reactHost_->jsInvoker(), [this] {
        closing_.reset();
        g_application_release(G_APPLICATION(application_));
        if (quitting_) {
          g_application_quit(G_APPLICATION(application_));
        }
      });
}

void Application::cancelClosing() {
  quitting_ = false;
  if (closing_) {
    closing_.reset();
    g_application_release(G_APPLICATION(application_));
  }
}

// Its windows close as their close buttons close them, then the app ends.
void Application::quit() {
  quitting_ = true;
  std::vector<GtkWindow*> windows;
  for (const auto& window : opened_) {
    if (!window.closing &&
        gtk_window_get_application(window.appWindow->window()) != nullptr) {
      windows.push_back(window.appWindow->window());
    }
  }
  if (windows.empty() && !closing_) {
    // Closed already, and done with what it does then.
    g_application_quit(G_APPLICATION(application_));
  }
  for (GtkWindow* window : windows) {
    gtk_window_close(window);
  }
}

Application::Window* Application::findWindow(GtkWindow* window) {
  for (auto& each : opened_) {
    if (each.appWindow->window() == window) {
      return &each;
    }
  }
  return nullptr;
}

size_t Application::openCount() const {
  return std::ranges::count(opened_, false, &Window::closing);
}

// The session is about to end, as at logout: the app goes to the background,
// as it does before it ends, and holds the session's end off, as GTK has
// apps do, until it has done what it does then (BackgroundTasksWait). It
// comes back if the session goes on. GTK ends the app as the session ends.
void Application::onQueryEnd(GtkApplication* application, gpointer self) {
  auto* app = static_cast<Application*>(self);
  if (!app->reactHost_ || app->sessionEnding_) {
    return;
  }
  const guint inhibition = gtk_application_inhibit(
      application, nullptr, GTK_APPLICATION_INHIBIT_LOGOUT, nullptr);
  const auto setEnding = [app](bool ending) {
    for (const auto& window : app->opened_) {
      window.appWindow->setEnding(ending);
    }
  };
  setEnding(true);
  app->sessionEnding_ = std::make_unique<BackgroundTasksWait>(
      app->reactHost_->jsInvoker(), [app, application, inhibition, setEnding] {
        app->sessionEnding_.reset();
        setEnding(false);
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
  // As Android names its HTTP cache's directory.
  g_autofree gchar* httpCache =
      g_build_filename(appCacheDirectory().c_str(), "http-cache", nullptr);
  NetworkThread::cacheResponsesIn(httpCache);
  // GNOME Shell's "New Window", and the launcher's, which it offers once the
  // app has it.
  if (app->newWindow_) {
    g_autoptr(GSimpleAction) newWindow =
        g_simple_action_new("new-window", nullptr);
    g_signal_connect(newWindow, "activate", G_CALLBACK(onNewWindow), app);
    g_action_map_add_action(G_ACTION_MAP(application), G_ACTION(newWindow));
  }
}

// Starts the app the first time. Launched again, with an application ID, the
// running app shows its active window, even one that has closed while the
// app ends, which then goes on, even if JavaScript had quit it.
void Application::show() {
  if (!reactHost_) {
    start();
    return;
  }
  AppWindow* window = windows_->activeWindow();
  if (window == nullptr) {
    return;
  }
  if (gtk_window_get_application(window->window()) == nullptr) {
    gtk_window_set_application(window->window(), application_);
    cancelClosing();
  }
  gtk_window_present(window->window());
}

void Application::start() {
  // The desktop's settings, as the windows' text renders.
  settingsWatch_ = std::make_unique<GtkSettingsWatch>(desktopSettings_);
  screenReaderStatus_ = std::make_unique<ScreenReaderStatus>(desktopSettings_);

  imageLoader_ = std::make_shared<ImageLoader>(blobs_);
  memoryWarnings_ = std::make_shared<MemoryWarnings>();
  memoryWarnings_->addObserver(imageLoader_);
  // Beside the cookies, as Android keeps I18nManager's settings in the app's
  // data.
  g_autofree gchar* i18nSettings =
      g_build_filename(appDataDirectory().c_str(), "i18n-manager.ini", nullptr);
  auto contextContainer = createContextContainer({
      .desktopSettings = desktopSettings_,
      .windows = windows_,
      .imageLoader = imageLoader_,
      .memoryWarnings = memoryWarnings_,
      .blobs = blobs_,
      .openedUrls = openedUrls_,
      .i18nUtil = std::make_shared<I18nUtil>(i18nSettings),
      .openWindow =
          [this](const WindowOptions& options) { return openWindow(options); },
      .quit = [this] { quit(); },
  });
  mountingManager_ =
      std::make_shared<GtkMountingManager>(contextContainer, packages_);
  contextContainer->insert(
      GtkMountingManager::kContextContainerKey,
      std::weak_ptr(mountingManager_));
  devSupport_ = createDevSupportManager({
      .options = options_,
      .title = title_,
      .windows = windows_,
      .mountingManager = mountingManager_,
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
  memoryWarnings_->addObserver(reactHost_);

  createWindow({.moduleName = options_.appName});
  reactHost_->load([this](bool loaded) {
    if (!loaded) {
      printLoadError();
      loadFailed_ = true;
      g_application_quit(G_APPLICATION(application_));
      return;
    }
    devSupport_->onAppLoaded(*opened_.front().surface);
  });
  if (!loadFailed_) {
    gtk_window_present(opened_.front().appWindow->window());
  }
}

SurfaceId Application::createWindow(const WindowOptions& options) {
  const SurfaceId surfaceId = opened_.empty()
      ? kMainSurfaceId
      : std::exchange(nextSurfaceId_, nextSurfaceId_ + 10);
  auto appWindow = std::make_unique<AppWindow>(
      application_,
      surfaceId,
      options.title.empty() ? title_ : options.title,
      WindowSize{
          .width = options.width.value_or(windowSize_.width),
          .height = options.height.value_or(windowSize_.height)},
      minimumWindowSize_,
      options.titleBar.value_or(windowTitleBar_),
      windows_);
  // The window's metrics follow its size.
  auto surface = ReactSurface::create(
      surfaceId,
      options.moduleName,
      options.initialProps,
      mountingManager_,
      windows_,
      desktopSettings_,
      [window = appWindow.get()](int /*width*/, int /*height*/) {
        window->updateMetrics();
      });
  surface->attach(reactHost_);
  appWindow->setSurfaceView(surface->view());
  GtkWindow* window = appWindow->window();
  g_signal_connect(window, "close-request", G_CALLBACK(onCloseRequest), this);
  g_signal_connect(window, "map", G_CALLBACK(onMap), this);
  opened_.push_back(
      {.appWindow = std::move(appWindow), .surface = std::move(surface)});
  return surfaceId;
}

SurfaceId Application::openWindow(const WindowOptions& options) {
  const SurfaceId surfaceId = createWindow(options);
  // The last window, closed as the app ends: it goes, as the app goes on with
  // this one.
  if (closing_) {
    cancelClosing();
    auto last = std::ranges::find_if(opened_, [](const Window& window) {
      return gtk_window_get_application(window.appWindow->window()) == nullptr;
    });
    if (last != opened_.end()) {
      gtk_window_set_application(last->appWindow->window(), application_);
      closeWindow(*last);
    }
  }
  gtk_window_present(opened_.back().appWindow->window());
  return surfaceId;
}

// Once a window shows, whose real size then reaches its surface before
// React's first commit, rather than during it.
void Application::onMap(GtkWidget* window, gpointer self) {
  if (auto* shown =
          static_cast<Application*>(self)->findWindow(GTK_WINDOW(window))) {
    shown->surface->start();
  }
}

void Application::onNewWindow(
    GSimpleAction* /*action*/,
    GVariant* /*parameter*/,
    gpointer self) {
  auto* app = static_cast<Application*>(self);
  if (!app->reactHost_) {
    app->show();
    return;
  }
  app->openWindow({.moduleName = *app->newWindow_});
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
  app->openedUrls_->open(std::move(urls), !app->reactHost_);
  app->show();
}

void Application::onShutdown(GApplication* /*application*/, gpointer self) {
  auto* app = static_cast<Application*>(self);
  app->closing_.reset();
  app->sessionEnding_.reset();
  // Stops the surfaces and the React instance, whose JavaScript then runs no
  // more. LogBox hides as it goes.
  app->reactHost_.reset();
  for (auto& window : app->opened_) {
    window.surface.reset();
  }
  app->devSupport_.reset();
  app->mountingManager_.reset();
  app->screenReaderStatus_.reset();
  app->settingsWatch_.reset();
  app->memoryWarnings_.reset();
  app->opened_.clear();
}

} // namespace rngtk
