#include "modules/BlobModule.h"

#include "modules/BlobData.h"

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

namespace {

// Releases a blob's bytes when JavaScript collects the Blob object that holds
// it, as Android's BlobCollector does. Any thread.
class BlobCollector : public jsi::HostObject {
 public:
  BlobCollector(std::shared_ptr<BlobStore> blobs, std::string blobId)
      : blobs_(std::move(blobs)), blobId_(std::move(blobId)) {}

  ~BlobCollector() override {
    blobs_->release(blobId_);
  }

 private:
  std::shared_ptr<BlobStore> blobs_;
  std::string blobId_;
};

} // namespace

BlobModule::BlobModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<BlobStore> blobs,
    std::function<std::shared_ptr<WebSocketModule>()> webSocketModule)
    : NativeBlobModuleCxxSpec(std::move(jsInvoker)),
      blobs_(std::move(blobs)),
      webSocketModule_(std::move(webSocketModule)) {}

// URL.createObjectURL's URLs are blob:<id>?offset=<offset>&size=<size>, as
// on iOS, which requests and images read from the store.
jsi::Object BlobModule::getConstants(jsi::Runtime& rt) {
  jsi::Object constants(rt);
  constants.setProperty(rt, "BLOB_URI_SCHEME", "blob");
  constants.setProperty(rt, "BLOB_URI_HOST", jsi::Value::null());
  return constants;
}

void BlobModule::addWebSocketHandler(jsi::Runtime& /*rt*/, double id) {
  if (auto webSocketModule = webSocketModule_()) {
    webSocketModule->setReceivesBlobs(static_cast<int>(id), true);
  }
}

void BlobModule::removeWebSocketHandler(jsi::Runtime& /*rt*/, double id) {
  if (auto webSocketModule = webSocketModule_()) {
    webSocketModule->setReceivesBlobs(static_cast<int>(id), false);
  }
}

void BlobModule::sendOverSocket(
    jsi::Runtime& rt,
    jsi::Object blob,
    double socketID) {
  auto webSocketModule = webSocketModule_();
  GBytes* bytes = BlobData::fromJs(rt, blob).bytes(*blobs_);
  if (webSocketModule && bytes != nullptr) {
    webSocketModule->sendBytes(static_cast<int>(socketID), bytes);
  }
  if (bytes != nullptr) {
    g_bytes_unref(bytes);
  }
}

// Joins the parts, [{type: 'blob' | 'string', data}], into a new blob.
void BlobModule::createFromParts(
    jsi::Runtime& rt,
    jsi::Array parts,
    std::string withId) {
  GByteArray* joined = g_byte_array_new();
  for (size_t i = 0; i < parts.size(rt); i++) {
    auto part = parts.getValueAtIndex(rt, i).asObject(rt);
    const auto type = part.getProperty(rt, "type").asString(rt).utf8(rt);
    if (type == "blob") {
      GBytes* bytes = BlobData::fromJs(rt, part.getPropertyAsObject(rt, "data"))
                          .bytes(*blobs_);
      if (bytes == nullptr) {
        g_byte_array_unref(joined);
        throw jsi::JSError(rt, "A part's Blob was released");
      }
      gsize size = 0;
      const auto* data =
          static_cast<const guint8*>(g_bytes_get_data(bytes, &size));
      g_byte_array_append(joined, data, static_cast<guint>(size));
      g_bytes_unref(bytes);
    } else {
      const auto text = part.getProperty(rt, "data").asString(rt).utf8(rt);
      g_byte_array_append(
          joined,
          reinterpret_cast<const guint8*>(text.data()),
          static_cast<guint>(text.size()));
    }
  }
  GBytes* bytes = g_byte_array_free_to_bytes(joined);
  blobs_->add(withId, bytes);
  g_bytes_unref(bytes);
}

void BlobModule::release(jsi::Runtime& /*rt*/, std::string blobId) {
  blobs_->release(blobId);
}

void BlobModule::installJSIBindingsWithRuntime(jsi::Runtime& runtime) {
  runtime.global().setProperty(
      runtime,
      "__blobCollectorProvider",
      jsi::Function::createFromHostFunction(
          runtime,
          jsi::PropNameID::forAscii(runtime, "__blobCollectorProvider"),
          1,
          [blobs = blobs_](
              jsi::Runtime& rt,
              const jsi::Value& /*thisValue*/,
              const jsi::Value* args,
              size_t /*count*/) {
            auto blobId = args[0].asString(rt).utf8(rt);
            const size_t size = blobs->size(blobId);
            auto collector = jsi::Object::createFromHostObject(
                rt, std::make_shared<BlobCollector>(blobs, std::move(blobId)));
            // So JavaScript collects Blobs as the memory they hold needs.
            collector.setExternalMemoryPressure(rt, size);
            return collector;
          }));
}

} // namespace rngtk
