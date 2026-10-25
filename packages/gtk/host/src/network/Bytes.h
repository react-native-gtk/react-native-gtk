#pragma once

#include <glib.h>

#include <string>
#include <utility>

namespace rngtk {

// `data` as GBytes, which take its buffer instead of copying it, as a body
// that arrived in chunks becomes a Blob or an image.
inline GBytes* takeBytes(std::string&& data) {
  auto* owned = new std::string(std::move(data));
  return g_bytes_new_with_free_func(
      owned->data(),
      owned->size(),
      [](gpointer owned) { delete static_cast<std::string*>(owned); },
      owned);
}

} // namespace rngtk
