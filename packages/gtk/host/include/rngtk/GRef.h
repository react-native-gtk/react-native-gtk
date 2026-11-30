#pragma once

#include <glib-object.h>

#include <memory>

namespace rngtk {

template <auto Free>
struct GRefFree {
  template <typename T>
  void operator()(T* pointer) const noexcept {
    Free(pointer);
  }
};

// A reference that a container holds, such as a vector or a map, which
// g_autoptr, for a local, cannot: released with `Free` along with the
// element. Adopts the reference it is given. The host's and packages' code
// holds a local with g_autoptr, and releases a member in its destructor with
// g_clear_object or g_clear_pointer.
template <typename T, auto Free>
using GRef = std::unique_ptr<T, GRefFree<Free>>;

// A reference to a GObject a container holds: take one with
// GObjectRef<T>(g_object_ref(object)).
template <typename T>
using GObjectRef = GRef<T, g_object_unref>;

} // namespace rngtk
