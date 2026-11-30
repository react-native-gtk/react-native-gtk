#pragma once

#include "runtime/GRef.h"

#include <glib.h>

#include <mutex>
#include <string>
#include <unordered_map>

namespace rngtk {

// The bytes of JavaScript's Blobs, by blob ID, as Android's BlobModule keeps
// them: what fetch and WebSockets receive as blobs, and what JavaScript
// builds, which requests, WebSockets and images then read. A blob goes when
// JavaScript releases it, or its Blob object is collected. Any thread.
class BlobStore {
 public:
  // Where the host's context container holds it, as a
  // std::shared_ptr<BlobStore>.
  static constexpr char kContextContainerKey[] = "RNGtkBlobStore";

  BlobStore() = default;
  BlobStore(const BlobStore&) = delete;
  BlobStore& operator=(const BlobStore&) = delete;

  // Keeps `bytes` under a new ID, which it returns.
  std::string add(GBytes* bytes);
  void add(const std::string& id, GBytes* bytes);
  void release(const std::string& id);

  // `size` bytes of the blob from `offset`, or null when the blob is gone or
  // has fewer. The caller owns the result.
  GBytes* get(const std::string& id, size_t offset, size_t size);
  // The blob's size, or 0 when it is gone.
  size_t size(const std::string& id);

  // A blob: URI's bytes, blob:<id>?offset=<offset>&size=<size>, as
  // URL.createObjectURL makes it, or null. The caller owns the result.
  GBytes* get(const std::string& uri);

 private:
  std::mutex mutex_;
  std::unordered_map<std::string, GRef<GBytes, g_bytes_unref>> blobs_;
};

} // namespace rngtk
