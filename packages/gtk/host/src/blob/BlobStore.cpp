#include "blob/BlobStore.h"

#include <cstdlib>

namespace rngtk {

std::string BlobStore::add(GBytes* bytes) {
  g_autofree gchar* uuid = g_uuid_string_random();
  std::string id = uuid;
  add(id, bytes);
  return id;
}

void BlobStore::add(const std::string& id, GBytes* bytes) {
  std::scoped_lock lock(mutex_);
  blobs_.insert_or_assign(id, GRef<GBytes, g_bytes_unref>(g_bytes_ref(bytes)));
}

void BlobStore::release(const std::string& id) {
  std::scoped_lock lock(mutex_);
  blobs_.erase(id);
}

GBytes* BlobStore::get(const std::string& id, size_t offset, size_t size) {
  std::scoped_lock lock(mutex_);
  auto entry = blobs_.find(id);
  if (entry == blobs_.end() ||
      offset + size > g_bytes_get_size(entry->second.get())) {
    return nullptr;
  }
  return g_bytes_new_from_bytes(entry->second.get(), offset, size);
}

size_t BlobStore::size(const std::string& id) {
  std::scoped_lock lock(mutex_);
  auto entry = blobs_.find(id);
  return entry != blobs_.end() ? g_bytes_get_size(entry->second.get()) : 0;
}

GBytes* BlobStore::get(const std::string& uri) {
  if (!uri.starts_with("blob:")) {
    return nullptr;
  }
  const auto query = uri.find('?');
  const std::string id = uri.substr(5, query - 5);
  size_t offset = 0;
  size_t size = this->size(id);
  if (query != std::string::npos) {
    g_auto(GStrv) params = g_strsplit(uri.c_str() + query + 1, "&", -1);
    for (gchar** param = params; *param != nullptr; param++) {
      if (g_str_has_prefix(*param, "offset=")) {
        offset = std::strtoull(*param + 7, nullptr, 10);
      } else if (g_str_has_prefix(*param, "size=")) {
        size = std::strtoull(*param + 5, nullptr, 10);
      }
    }
  }
  return get(id, offset, size);
}

} // namespace rngtk
