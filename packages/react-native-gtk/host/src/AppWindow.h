#pragma once

#include "WindowState.h"

#include <gtk/gtk.h>

#include <memory>
#include <string>

namespace rngtk {

// The app's window, which shows its surface. Keeps the window state current
// as the window resizes, moves between monitors, changes scale, gains or
// loses the focus, or is hidden, and as the desktop's text scaling changes.
// Use on the main thread.
class AppWindow {
 public:
  AppWindow(
      GtkApplication* application,
      const std::string& title,
      std::shared_ptr<WindowState> windowState);
  ~AppWindow();
  AppWindow(const AppWindow&) = delete;
  AppWindow& operator=(const AppWindow&) = delete;

  GtkWindow* window() const {
    return window_;
  }

  // Shows `surfaceView`, a surface's root view, which fills the window.
  void setSurfaceView(GtkWidget* surfaceView);

  // Reports the window's metrics to the window state. Call when the surface
  // view is allocated a new size.
  void updateMetrics();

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
  static void onActivitySourceChanged(
      GObject* source,
      GParamSpec* property,
      gpointer appWindow);

  GtkWindow* window_;
  GtkWidget* surfaceView_{nullptr};
  std::shared_ptr<WindowState> windowState_;
};

} // namespace rngtk
