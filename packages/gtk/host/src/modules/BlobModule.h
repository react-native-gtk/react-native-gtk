#pragma once

#include "modules/WebSocketModule.h"
#include "network/BlobStore.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <ReactCommon/TurboModuleWithJSIBindings.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// React Native's BlobModule, as Android's: the Blobs JavaScript builds and
// releases, in the host's blob store, and the Blobs of WebSockets whose
// binaryType is 'blob'. It installs the collector that releases a Blob's
// bytes once JavaScript collects its Blob object (__blobCollectorProvider),
// as Android's BlobCollector does. JavaScript calls it on its thread.
class BlobModule : public facebook::react::NativeBlobModuleCxxSpec<BlobModule>,
                   public facebook::react::TurboModuleWithJSIBindings {
 public:
  // `webSocketModule` gives the instance's WebSocket module, if JavaScript
  // has asked for it.
  BlobModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<BlobStore> blobs,
      std::function<std::shared_ptr<WebSocketModule>()> webSocketModule);

  facebook::jsi::Object getConstants(facebook::jsi::Runtime& rt);
  // Requests take and give Blobs whether JavaScript asks or not.
  void addNetworkingHandler(facebook::jsi::Runtime& /*rt*/) {}
  void addWebSocketHandler(facebook::jsi::Runtime& rt, double id);
  void removeWebSocketHandler(facebook::jsi::Runtime& rt, double id);
  void sendOverSocket(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object blob,
      double socketID);
  void createFromParts(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Array parts,
      std::string withId);
  void release(facebook::jsi::Runtime& rt, std::string blobId);

 private:
  void installJSIBindingsWithRuntime(facebook::jsi::Runtime& runtime) override;

  std::shared_ptr<BlobStore> blobs_;
  std::function<std::shared_ptr<WebSocketModule>()> webSocketModule_;
};

} // namespace rngtk
