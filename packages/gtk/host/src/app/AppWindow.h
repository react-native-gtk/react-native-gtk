#pragma once

#include "app/WindowState.h"

#include <rngtk/Host.h>

#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// The app's window, which shows its surface. Keeps the window state current
// as the window resizes, moves between monitors, changes scale, gains or
// loses the focus, or is hidden, and as the desktop's text scaling, color
// scheme, animations or contrast change.
// Use on the main thread.
class AppWindow {
 public:
  // Creates the window, with `content` as its content
  // (ApplicationConfig::createWindow), at `size`, with `minimumSize` as the
  // least the user can resize it to (App::windowSize, minimumWindowSize).
  using CreateWindow = std::function<
      GtkWindow*(GtkApplication* application, GtkWidget* content)>;

  AppWindow(
      GtkApplication* application,
      const std::string& title,
      WindowSize size,
      WindowSize minimumSize,
      std::shared_ptr<WindowState> windowState,
      const CreateWindow& createWindow);
  ~AppWindow();
  AppWindow(const AppWindow&) = delete;
  AppWindow& operator=(const AppWindow&) = delete;

  GtkWindow* window() const {
    return window_;
  }

  // Shows `surfaceView`, a surface's root view, which fills the window.
  void setSurfaceView(GtkWidget* surfaceView);

  // Shows `widget` over the surface view, such as LogBox's surface or a
  // development banner. It fills the window unless it aligns itself.
  void addOverlay(GtkWidget* widget);

  // Reports the window's metrics to the window state. Call when the surface
  // view is allocated a new size.
  void updateMetrics();

 private:
  WindowState::Metrics metrics() const;
  void updateActivity();
  void updateColorScheme();
  void updateAccessibility();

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
  static void onColorSchemeChanged(
      GObject* settings,
      GParamSpec* property,
      gpointer appWindow);
  static void onAccessibilityChanged(
      GObject* settings,
      GParamSpec* property,
      gpointer appWindow);

  GtkWindow* window_;
  // Holds the surface view, and what shows over it.
  GtkWidget* overlay_;
  GtkWidget* surfaceView_{nullptr};
  // The size the window opens at.
  WindowSize size_;
  std::shared_ptr<WindowState> windowState_;
};

// The application's most recently focused window, the parent of the dialogs
// and launchers that native modules show, or null before it has one. Call on
// the main thread.
GtkWindow* activeAppWindow();

} // namespace rngtk
