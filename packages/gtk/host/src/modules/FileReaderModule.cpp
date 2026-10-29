#include "modules/FileReaderModule.h"

#include "modules/BlobData.h"
#include "network/TextDecoder.h"

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

FileReaderModule::FileReaderModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<BlobStore> blobs)
    : NativeFileReaderModuleCxxSpec(std::move(jsInvoker)),
      blobs_(std::move(blobs)) {}

AsyncPromise<std::string> FileReaderModule::readAsDataURL(
    jsi::Runtime& rt,
    jsi::Object data) {
  AsyncPromise<std::string> promise(rt, jsInvoker_);
  const auto blob = BlobData::fromJs(rt, data);
  GBytes* bytes = blob.bytes(*blobs_);
  if (bytes == nullptr) {
    promise.reject("The Blob was released");
    return promise;
  }
  gsize size = 0;
  const auto* contents =
      static_cast<const guchar*>(g_bytes_get_data(bytes, &size));
  gchar* encoded = g_base64_encode(contents, size);
  promise.resolve(
      "data:" +
      (blob.type.empty() ? std::string("application/octet-stream")
                         : blob.type) +
      ";base64," + encoded);
  g_free(encoded);
  g_bytes_unref(bytes);
  return promise;
}

AsyncPromise<std::string> FileReaderModule::readAsText(
    jsi::Runtime& rt,
    jsi::Object data,
    std::string encoding) {
  AsyncPromise<std::string> promise(rt, jsInvoker_);
  GBytes* bytes = BlobData::fromJs(rt, data).bytes(*blobs_);
  if (bytes == nullptr) {
    promise.reject("The Blob was released");
    return promise;
  }
  gsize size = 0;
  const auto* contents =
      static_cast<const char*>(g_bytes_get_data(bytes, &size));
  promise.resolve(TextDecoder(encoding).decode(contents, size, true));
  g_bytes_unref(bytes);
  return promise;
}

} // namespace rngtk
