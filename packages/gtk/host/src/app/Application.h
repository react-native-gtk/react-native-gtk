#pragma once

#include "app/Options.h"

#include <rngtk/Host.h>
#include <rngtk/Package.h>

#include <gtk/gtk.h>

#include <memory>
#include <string>
#include <vector>

namespace rngtk {

class AppWindow;
class BackgroundTasksWait;
class BlobStore;
class DesktopSettings;
class DevSupportManager;
class GtkMountingManager;
class GtkSettingsWatch;
class ImageLoader;
class OpenedUrls;
class ReactHost;
class ReactSurface;
class ScreenReaderStatus;
class WindowState;

// The app's GtkApplication, and what the host runs in it: the desktop's
// settings, the window, which shows the app's surface, and the React host,
// which runs it. It starts as GApplication starts it, shows as it is
// activated or opened with files and URLs, goes to the background as its
// window closes or the session ends, and stops as GApplication shuts down.
// Main thread only.
class Application {
 public:
  // Runs `app`, whose packages start with the core package, with `config`,
  // what they changed (configureApplication).
  Application(App app, ApplicationConfig config);
  ~Application();
  Application(const Application&) = delete;
  Application& operator=(const Application&) = delete;

  // Runs the application: its exit status.
  int run(int argc, char** argv);

 private:
  // GApplication's signals.
  static gint onHandleLocalOptions(
      GApplication* application,
      GVariantDict* dictionary,
      gpointer self);
  static void onStartup(GApplication* application, gpointer self);
  static void onActivate(GtkApplication* application, gpointer self);
  static void onOpen(
      GtkApplication* application,
      GFile** files,
      gint fileCount,
      const gchar* hint,
      gpointer self);
  static void onQueryEnd(GtkApplication* application, gpointer self);
  static void onShutdown(GApplication* application, gpointer self);
  static gboolean onCloseRequest(GtkWindow* window, gpointer self);

  // Shows the app, as it is activated or opened.
  void show();
  // Creates the window, and what runs the app in it.
  void createWindow();
  // Ends the app as JavaScript asks (GtkWindowModule::quit).
  void quit();
  void printLoadError() const;

  GtkApplication* application_;
  // The app's name, its bundle file and the entry file Metro bundles, which
  // the command line can replace in development builds.
  std::string defaultAppName_;
  std::string defaultBundle_;
  std::string defaultEntry_;
  // What the host runs, once GApplication has parsed the command line.
  Options options_;
  // The window's title, and the application's name (app.json's
  // displayName), or empty for the app's name. Then its size as it opens and
  // least size.
  std::string title_;
  WindowSize windowSize_;
  WindowSize minimumWindowSize_;
  std::vector<std::unique_ptr<Package>> packages_;
  // What the packages changed, with the host's defaults for the rest.
  ApplicationConfig config_;
  bool loadFailed_{false};
  // What the app waits for before it ends, as its window has closed, while
  // the host holds the application.
  std::unique_ptr<BackgroundTasksWait> closing_;
  // JavaScript asked the app to end: once its window has closed, it does,
  // even while a package holds it.
  bool quitting_{false};
  // What the app waits for before the session ends, as at logout, while the
  // host inhibits its end.
  std::unique_ptr<BackgroundTasksWait> sessionEnding_;
  std::shared_ptr<DesktopSettings> desktopSettings_;
  std::shared_ptr<WindowState> windowState_;
  // The files and URLs the app is opened with, which Linking gives.
  std::shared_ptr<OpenedUrls> openedUrls_;
  std::unique_ptr<AppWindow> window_;
  std::unique_ptr<GtkSettingsWatch> settingsWatch_;
  std::unique_ptr<ScreenReaderStatus> screenReaderStatus_;
  // JavaScript's Blobs, which networking, WebSockets and images share.
  std::shared_ptr<BlobStore> blobs_;
  std::shared_ptr<ImageLoader> imageLoader_;
  std::shared_ptr<GtkMountingManager> mountingManager_;
  std::shared_ptr<ReactHost> reactHost_;
  // The app's surface, which the window shows.
  std::shared_ptr<ReactSurface> surface_;
  // What the React host does differently while developing.
  std::shared_ptr<DevSupportManager> devSupport_;
};

} // namespace rngtk
