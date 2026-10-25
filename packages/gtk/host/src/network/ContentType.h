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
  GHashTable* params =
      soup_header_parse_semi_param_list(contentType.c_str() + separator + 1);
  const auto* charset =
      static_cast<const char*>(g_hash_table_lookup(params, "charset"));
  std::string result = charset != nullptr ? charset : "";
  soup_header_free_param_list(params);
  return result;
}

} // namespace rngtk
