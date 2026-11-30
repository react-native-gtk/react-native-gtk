#pragma once

#include "runtime/GObjectRef.h"

#include <gtk/gtk.h>

namespace rngtk {

// A weak reference to a widget, which any thread can hold and drop, for a
// widget that may go first, as the window's do when it closes.
class WeakWidget {
 public:
  // A reference to the widget, which goes with it.
  using Ref = GObjectRef<GtkWidget>;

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
