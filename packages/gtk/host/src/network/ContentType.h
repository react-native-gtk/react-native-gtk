#pragma once

#include <libsoup/soup.h>

#include <string>

namespace rngtk {

// The charset a Content-Type gives, or empty.
inline std::string charsetOf(const std::string& contentType) {
  const auto separator = contentType.find(';');
  if (separator == std::string::npos) {
    return "";
  }
  g_autoptr(GHashTable) params =
      soup_header_parse_semi_param_list(contentType.c_str() + separator + 1);
  const auto* charset =
      static_cast<const char*>(g_hash_table_lookup(params, "charset"));
  return charset != nullptr ? charset : "";
}

// A Content-Type's media type, lowercase and without its parameters, as a
// Blob's type is.
inline std::string mediaTypeOf(const std::string& contentType) {
  g_autofree gchar* mediaType =
      g_ascii_strdown(contentType.substr(0, contentType.find(';')).c_str(), -1);
  return g_strstrip(mediaType);
}

} // namespace rngtk
