#include "network/LocalResources.h"

#include <gio/gio.h>

#include <string_view>

namespace rngtk {

GBytes* dataUriBytes(const std::string& uri, std::string& mediaType) {
  const auto comma = uri.find(',');
  if (!uri.starts_with("data:") || comma == std::string::npos) {
    return nullptr;
  }
  std::string_view header(uri.data() + 5, comma - 5);
  const char* payload = uri.c_str() + comma + 1;
  const bool base64 = header.ends_with(";base64");
  if (base64) {
    header.remove_suffix(7);
  }
  mediaType = header.empty() ? "text/plain;charset=US-ASCII" : header;
  if (base64) {
    gsize length = 0;
    guchar* data = g_base64_decode(payload, &length);
    return g_bytes_new_take(data, length);
  }
  return g_uri_unescape_bytes(payload, -1, nullptr, nullptr);
}

bool isLocalResource(const std::string& uri) {
  return uri.starts_with("file:") || uri.starts_with("data:");
}

GBytes* readLocalResource(
    const std::string& uri,
    std::string& contentType,
    std::string& error) {
  if (uri.starts_with("data:")) {
    GBytes* bytes = dataUriBytes(uri, contentType);
    if (bytes == nullptr) {
      error = "Invalid data URI";
    }
    return bytes;
  }
  GFile* file = uri.starts_with('/') ? g_file_new_for_path(uri.c_str())
                                     : g_file_new_for_uri(uri.c_str());
  gchar* contents = nullptr;
  gsize length = 0;
  GError* loadError = nullptr;
  const gboolean loaded = g_file_load_contents(
      file, nullptr, &contents, &length, nullptr, &loadError);
  if (!loaded) {
    error = loadError->message;
    g_error_free(loadError);
    g_object_unref(file);
    return nullptr;
  }
  gchar* path = g_file_get_path(file);
  gchar* type = g_content_type_guess(
      path, reinterpret_cast<const guchar*>(contents), length, nullptr);
  gchar* mimeType = g_content_type_get_mime_type(type);
  contentType = mimeType != nullptr ? mimeType : "";
  g_free(mimeType);
  g_free(type);
  g_free(path);
  g_object_unref(file);
  return g_bytes_new_take(contents, length);
}

} // namespace rngtk
