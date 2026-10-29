#pragma once

#include <gtk/gtk.h>

#include <memory>

namespace rngtk {

// A weak reference to a widget, which any thread can hold and drop, for a
// widget that may go first, as the window's do when it closes.
class WeakWidget {
 public:
  struct Unref {
    void operator()(GtkWidget* widget) const {
      g_object_unref(widget);
    }
  };
  // A reference to the widget, which goes with it.
  using Ref = std::unique_ptr<GtkWidget, Unref>;

  explicit WeakWidget(GtkWidget* widget) {
    g_weak_ref_init(&ref_, widget);
  }
  ~WeakWidget() {
    g_weak_ref_clear(&ref_);
  }
  WeakWidget(const WeakWidget&) = delete;
  WeakWidget& operator=(const WeakWidget&) = delete;

  // The widget, or null once it has gone. Main thread only, where widgets
  // go.
  Ref get() const {
    return Ref(static_cast<GtkWidget*>(g_weak_ref_get(&ref_)));
  }

 private:
  mutable GWeakRef ref_;
};

} // namespace rngtk
