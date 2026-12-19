#pragma once

// What a component that shows its own header bar builds on, as the adwaita
// package's HeaderBar does: it hides its window's title bar while it shows,
// as <TitleBar hidden /> would from where it is. Part of the host's public
// API, versioned with the platform.

#include <gtk/gtk.h>

namespace rngtk {

class AppWindow;

// Asks `widget`'s window's title bar to hide, or to show, while `widget` is
// mapped, as a TitleBar asks: the window's title bar does as the last request
// mapped asks, as React Native's StatusBar does with its stack, and shows
// without one. A widget in a dialog (AdwDialog), which has its own title,
// asks nothing. `widget` outlives the request. Main thread only.
class TitleBarRequest {
 public:
  TitleBarRequest(GtkWidget* widget, bool hidden);
  ~TitleBarRequest();
  TitleBarRequest(const TitleBarRequest&) = delete;
  TitleBarRequest& operator=(const TitleBarRequest&) = delete;

  bool hidden() const {
    return hidden_;
  }
  void setHidden(bool hidden);

 private:
  static void onMap(GtkWidget* widget, gpointer self);
  static void onUnmap(GtkWidget* widget, gpointer self);

  GtkWidget* widget_;
  bool hidden_;
  // The window it asks, while `widget_` is mapped.
  AppWindow* window_{nullptr};
};

} // namespace rngtk
