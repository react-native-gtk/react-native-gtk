#pragma once

// Which widget has the keyboard focus, as React Native's focus and blur events
// report it: the window's focus widget. A window keeps it while another
// window, such as a file chooser, makes it inactive, which GTK's focus
// controllers and state flags take as the focus leaving, and coming back as it
// ends, and while an alert in the window has the focus (`keepKeyboardFocus`).
// Android and iOS keep a view's focus then, and so does this.

#include <adwaita.h>
#include <gtk/gtk.h>

#include <functional>

namespace rngtk {

// Calls `changed` as `widget` takes and loses the keyboard focus, from when
// it is created until it is destroyed: as the window's focus widget becomes
// `widget`, or, with `withinWidget`, `widget` or a widget in it, and as it
// stops being one. Not as the window becomes inactive, or active again, or
// while a dialog keeps the focus. When
// one change moves the focus from a widget to another, the first loses it
// before the other takes it. Main thread only.
class KeyboardFocusWatch {
 public:
  KeyboardFocusWatch(
      GtkWidget* widget,
      bool withinWidget,
      std::function<void(bool focused)> changed);
  ~KeyboardFocusWatch();

  KeyboardFocusWatch(const KeyboardFocusWatch&) = delete;
  KeyboardFocusWatch& operator=(const KeyboardFocusWatch&) = delete;

  // Whether `focus`, a window's focus widget, or null, is the widget's.
  bool isFocused(GtkWidget* focus) const;
  void notify(bool focused) const;

 private:
  GtkWidget* const widget_;
  const bool withinWidget_;
  const std::function<void(bool focused)> changed_;
  gulong rootHandler_{0};
};

// Keeps the focus of `window` the views' while `dialog`, which it presents,
// has it, until it closes: as an alert's window would, which takes the focus
// and gives it back.
void keepKeyboardFocus(GtkWindow* window, AdwDialog* dialog);

} // namespace rngtk
