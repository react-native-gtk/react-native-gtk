#pragma once

#include <glib-object.h>

#include <memory>

namespace rngtk {

struct GObjectUnref {
  void operator()(gpointer object) const noexcept {
    g_object_unref(object);
  }
};

// A reference to a GObject that a container holds, such as a vector, which
// g_autoptr, for a local, cannot: released with the element. Take one with
// GObjectRef<T>(g_object_ref(object)), or adopt a reference given.
template <typename T>
using GObjectRef = std::unique_ptr<T, GObjectUnref>;

} // namespace rngtk
