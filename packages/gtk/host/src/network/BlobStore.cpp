#include "network/BlobStore.h"

#include <cstdlib>

namespace rngtk {

BlobStore::~BlobStore() {
  for (const auto& [id, bytes] : blobs_) {
    g_bytes_unref(bytes);
  }
}

std::string BlobStore::add(GBytes* bytes) {
  gchar* uuid = g_uuid_string_random();
  std::string id = uuid;
  g_free(uuid);
  add(id, bytes);
  return id;
}

void BlobStore::add(const std::string& id, GBytes* bytes) {
  std::scoped_lock lock(mutex_);
  auto [entry, added] = blobs_.try_emplace(id, g_bytes_ref(bytes));
  if (!added) {
    g_bytes_unref(entry->second);
    entry->second = g_bytes_ref(bytes);
  }
}

void BlobStore::release(const std::string& id) {
  std::scoped_lock lock(mutex_);
  if (auto entry = blobs_.find(id); entry != blobs_.end()) {
    g_bytes_unref(entry->second);
    blobs_.erase(entry);
  }
}

GBytes* BlobStore::get(const std::string& id, size_t offset, size_t size) {
  std::scoped_lock lock(mutex_);
  auto entry = blobs_.find(id);
  if (entry == blobs_.end() ||
      offset + size > g_bytes_get_size(entry->second)) {
    return nullptr;
  }
  return g_bytes_new_from_bytes(entry->second, offset, size);
}

size_t BlobStore::size(const std::string& id) {
  std::scoped_lock lock(mutex_);
  auto entry = blobs_.find(id);
  return entry != blobs_.end() ? g_bytes_get_size(entry->second) : 0;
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
    gchar** params = g_strsplit(uri.c_str() + query + 1, "&", -1);
    for (gchar** param = params; *param != nullptr; param++) {
      if (g_str_has_prefix(*param, "offset=")) {
        offset = std::strtoull(*param + 7, nullptr, 10);
      } else if (g_str_has_prefix(*param, "size=")) {
        size = std::strtoull(*param + 5, nullptr, 10);
      }
    }
    g_strfreev(params);
  }
  return get(id, offset, size);
}

} // namespace rngtk
