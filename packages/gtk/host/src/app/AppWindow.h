#pragma once

#include "app/Windows.h"

#include <rngtk/ActiveWindow.h>
#include <rngtk/Host.h>
#include <rngtk/TitleBar.h>

#include <React/RendererCore.h>
#include <gtk/gtk.h>

#include <memory>
#include <string>
#include <vector>

namespace rngtk {

// One of the app's windows, an AdwApplicationWindow, which shows a surface
// under its title bar: an AdwHeaderBar with the window's title, shown while
// the app shows none of its own (TitleBar), and the window isn't full screen.
// Keeps its state in the app's windows, by the surface's ID, as the window
// resizes, moves between monitors, changes scale, gains or loses the focus, is
// hidden, maximized or made full screen, from when it is created until it is
// destroyed. Its own window group keeps the modal dialogs of the app's other
// windows from blocking it, as GNOME's apps give each window one. Main thread
// only.
class AppWindow {
 public:
  // A window of `application` showing the surface `surfaceId`, at `size`,
  // with `minimumSize` as the least the user can resize it to
  // (App::windowSize, minimumWindowSize).
  AppWindow(
      GtkApplication* application,
      facebook::react::SurfaceId surfaceId,
      const std::string& title,
      WindowSize size,
      WindowSize minimumSize,
      std::shared_ptr<Windows> windows);
  // Destroys the window.
  ~AppWindow();
  AppWindow(const AppWindow&) = delete;
  AppWindow& operator=(const AppWindow&) = delete;

  GtkWindow* window() const {
    return window_;
  }
  // The surface it shows.
  facebook::react::SurfaceId surfaceId() const {
    return surfaceId_;
  }

  // Shows `surfaceView`, a surface's root view, which fills the window.
  void setSurfaceView(GtkWidget* surfaceView);
  // The surface's root view, or null before it shows one.
  GtkWidget* surfaceView() const {
    return surfaceView_;
  }

  // Shows `widget` over the surface view, such as LogBox's surface or a
  // development banner, until removeOverlay. It fills the window unless it
  // aligns itself.
  void addOverlay(GtkWidget* widget);
  void removeOverlay(GtkWidget* widget);

  // Reports the window's metrics. Call when the surface view is allocated a
  // new size.
  void updateMetrics();

  // While the app may end, as the session ends, it is in the background,
  // whatever the window shows.
  void setEnding(bool ending);

  // The window's title bar does as the last request pushed asks, and shows
  // without one (TitleBarRequest). A request is pushed as its widget maps,
  // and popped as it unmaps, which it is before the window goes.
  void pushTitleBar(const TitleBarRequest* request);
  void popTitleBar(const TitleBarRequest* request);
  // As a pushed request changes.
  void titleBarChanged();

  // The window `widget` is in, or null for none.
  static AppWindow* of(GtkWidget* widget);

 private:
  WindowState::Metrics metrics() const;
  void updateActivity();

  static void onRealize(GtkWidget* window, gpointer appWindow);
  static void onMetricsSourceChanged(
      GObject* source,
      GParamSpec* property,
      gpointer appWindow);
  static void onMonitorEntered(
      GdkSurface* surface,
      GdkMonitor* monitor,
      gpointer appWindow);
  static void
  onPlacementChanged(GObject* window, GParamSpec* property, gpointer appWindow);
  static void onActivitySourceChanged(
      GObject* source,
      GParamSpec* property,
      gpointer appWindow);

  const facebook::react::SurfaceId surfaceId_;
  GtkWindow* window_;
  // The window's title bar, the top bar of its toolbar view, whose content
  // is the overlay.
  GtkWidget* titleBar_;
  std::vector<const TitleBarRequest*> titleBars_;
  // Holds the surface view, and what shows over it.
  GtkWidget* overlay_;
  GtkWidget* surfaceView_{nullptr};
  // The size the window opens at.
  WindowSize size_;
  bool ending_{false};
  std::shared_ptr<Windows> windows_;
  // Its state, which it reports to `windows_` as it changes.
  WindowState state_;
};

} // namespace rngtk
