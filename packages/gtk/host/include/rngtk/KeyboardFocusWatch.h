#pragma once

// The keyboard focus of a component's GTK widget, as React Native's focus and
// blur events report a view's: the window's focus widget, which a window
// keeps while it is inactive, or while an alert in it has the focus. Part of
// the host's public API, versioned with the platform.

#include <gtk/gtk.h>

#include <functional>

namespace rngtk {

// Calls `changed` as `widget` takes and loses the keyboard focus, from when
// it is created until it is destroyed: as the window's focus widget becomes
// `widget`, or, with `withinWidget`, `widget` or a widget in it, and as it
// stops being one. Not as the window becomes inactive, or active again, or
// while a dialog keeps the focus. When one change moves the focus from a
// widget to another, the first loses it before the other takes it. Main
// thread only.
class KeyboardFocusWatch {
 public:
  KeyboardFocusWatch(
      GtkWidget* widget,
      bool withinWidget,
      std::function<void(bool focused)> changed);
  ~KeyboardFocusWatch();

  KeyboardFocusWatch(const KeyboardFocusWatch&) = delete;
  KeyboardFocusWatch& operator=(const KeyboardFocusWatch&) = delete;

 private:
  // The host's, which tells watches their widgets' focus changed.
  friend class KeyboardFocusWatches;

  // Whether `focus`, a window's focus widget, or null, is the widget's.
  bool isFocused(GtkWidget* focus) const;

  GtkWidget* const widget_;
  const bool withinWidget_;
  const std::function<void(bool focused)> changed_;
  gulong rootHandler_{0};
};

} // namespace rngtk
