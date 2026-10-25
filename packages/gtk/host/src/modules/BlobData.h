#pragma once

#include "network/BlobStore.h"

#include <jsi/jsi.h>

#include <string>

namespace rngtk {

// A Blob's data, as JavaScript gives it: {blobId, offset, size, type}.
struct BlobData {
  static BlobData fromJs(
      facebook::jsi::Runtime& rt,
      const facebook::jsi::Object& data) {
    auto type = data.getProperty(rt, "type");
    return BlobData{
        .id = data.getProperty(rt, "blobId").asString(rt).utf8(rt),
        .offset =
            static_cast<size_t>(data.getProperty(rt, "offset").asNumber()),
        .size = static_cast<size_t>(data.getProperty(rt, "size").asNumber()),
        .type = type.isString() ? type.getString(rt).utf8(rt) : ""};
  }

  // Its bytes, or null when the blob is gone. The caller owns them.
  GBytes* bytes(BlobStore& blobs) const {
    return blobs.get(id, offset, size);
  }

  std::string id;
  size_t offset;
  size_t size;
  std::string type;
};

} // namespace rngtk
