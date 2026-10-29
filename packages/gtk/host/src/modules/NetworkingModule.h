#pragma once

#include "network/BlobStore.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <string>

namespace rngtk {

class NetworkRequests;

// React Native's Networking module, for fetch and XMLHttpRequest, with the
// Android spec the platform's JavaScript takes, as Android's NetworkingModule:
// requests go out with libsoup on the network thread, file and data URIs are
// read off it, and the session keeps cookies. Blobs, which fetch's responses
// are, go in `blobs`, as do the bodies they send, and URL.createObjectURL's
// URLs. JavaScript calls it on its thread.
class NetworkingModule
    : public facebook::react::NativeNetworkingAndroidCxxSpec<NetworkingModule> {
 public:
  NetworkingModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<BlobStore> blobs);
  ~NetworkingModule() override;

  void sendRequest(
      facebook::jsi::Runtime& rt,
      std::string method,
      std::string url,
      double requestId,
      facebook::jsi::Array headers,
      facebook::jsi::Object data,
      std::string responseType,
      bool useIncrementalUpdates,
      double timeout,
      bool withCredentials);
  void abortRequest(facebook::jsi::Runtime& rt, double requestId);
  void clearCookies(
      facebook::jsi::Runtime& rt,
      facebook::react::AsyncCallback<bool> callback);

  // The events go out whether JavaScript listens or not.
  void addListener(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*eventName*/) {}
  void removeListeners(facebook::jsi::Runtime& /*rt*/, double /*count*/) {}

 private:
  // The requests on the network thread, which outlive the module until they
  // stop.
  std::shared_ptr<NetworkRequests> requests_;
};

} // namespace rngtk
