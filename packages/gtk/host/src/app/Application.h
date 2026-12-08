#pragma once

#include "app/Options.h"
#include "modules/GtkWindowModule.h"

#include <rngtk/Host.h>
#include <rngtk/Package.h>

#include <gtk/gtk.h>

#include <memory>
#include <optional>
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
class MemoryWarnings;
class OpenedUrls;
class ReactHost;
class ReactSurface;
class ScreenReaderStatus;
class Windows;

// The app's GtkApplication, and what the host runs in it: the desktop's
// settings, the app's windows, each showing a surface of its own, the main
// window first, and the React host, which runs them. It starts as
// GApplication starts it, shows as it is activated or opened with files and
// URLs, goes to the background as its last window closes or the session
// ends, and stops as GApplication shuts down. Main thread only.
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
  static void
  onNewWindow(GSimpleAction* action, GVariant* parameter, gpointer self);
  static gboolean onCloseRequest(GtkWindow* window, gpointer self);
  static void onMap(GtkWidget* window, gpointer self);

  // One of the app's windows, and the surface it shows.
  struct Window {
    std::unique_ptr<AppWindow> appWindow;
    std::shared_ptr<ReactSurface> surface;
    // Closing, once it is not the last: its surface stopped, it goes once
    // the surface's views have.
    bool closing{false};
  };

  // Shows the app, as it is activated or opened.
  void show();
  // Starts React Native, with the main window.
  void start();
  // Creates a window, which shows once presented, and returns its surface's
  // ID.
  facebook::react::SurfaceId createWindow(const WindowOptions& options);
  // Opens a window, as JavaScript or "New Window" asks.
  facebook::react::SurfaceId openWindow(const WindowOptions& options);
  Window* findWindow(GtkWindow* window);
  // The windows open, not closing.
  size_t openCount() const;
  // Closes a window that is not the last: React unmounts its surface's
  // component, then it goes.
  void closeWindow(Window& window);
  // Closes the last window, as the app goes to the background before it
  // ends: it hides, and leaves the application.
  void closeLastWindow(GtkWindow* window);
  // The last window shows again, as the app is launched, or opens another,
  // before it ends: the app goes on.
  void cancelClosing();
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
  // The windows' title, and the application's name (app.json's
  // displayName), or empty for the app's name. Then their size as they open
  // and least size.
  std::string title_;
  WindowSize windowSize_;
  WindowSize minimumWindowSize_;
  // The component "New Window" opens, or nothing for none.
  std::optional<std::string> newWindow_;
  std::vector<std::unique_ptr<Package>> packages_;
  // What the packages changed, with the host's defaults for the rest.
  ApplicationConfig config_;
  bool loadFailed_{false};
  // What the app waits for before it ends, as its last window has closed,
  // while the host holds the application.
  std::unique_ptr<BackgroundTasksWait> closing_;
  // JavaScript asked the app to end: once its windows have closed, it does,
  // even while a package holds it.
  bool quitting_{false};
  // What the app waits for before the session ends, as at logout, while the
  // host inhibits its end.
  std::unique_ptr<BackgroundTasksWait> sessionEnding_;
  std::shared_ptr<DesktopSettings> desktopSettings_;
  std::shared_ptr<Windows> windows_;
  // The files and URLs the app is opened with, which Linking gives.
  std::shared_ptr<OpenedUrls> openedUrls_;
  // The app's windows, in the order they opened.
  std::vector<Window> opened_;
  // The next window's surface, beside the main window's, 1, and LogBox's, 11:
  // React Native's root tags end in 1, apart from its views' tags.
  facebook::react::SurfaceId nextSurfaceId_{21};
  std::unique_ptr<GtkSettingsWatch> settingsWatch_;
  std::unique_ptr<ScreenReaderStatus> screenReaderStatus_;
  // JavaScript's Blobs, which networking, WebSockets and images share.
  std::shared_ptr<BlobStore> blobs_;
  std::shared_ptr<ImageLoader> imageLoader_;
  std::shared_ptr<MemoryWarnings> memoryWarnings_;
  std::shared_ptr<GtkMountingManager> mountingManager_;
  std::shared_ptr<ReactHost> reactHost_;
  // What the React host does differently while developing.
  std::shared_ptr<DevSupportManager> devSupport_;
};

} // namespace rngtk
