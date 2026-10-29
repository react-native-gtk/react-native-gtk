#pragma once

#include "network/BlobStore.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <optional>
#include <string>

namespace rngtk {

class WebSocketConnections;

// React Native's WebSocket module, as Android's WebSocketModule: connections
// with libsoup on the network thread, with the protocols and headers
// JavaScript asks for, and the Origin of the URL unless it gives one, as
// Android sends it. Binary messages go both ways as base64, as JavaScript
// gives and takes them, or as Blobs, in `blobs`, for a socket whose
// binaryType is 'blob'. JavaScript calls it on its thread.
class WebSocketModule
    : public facebook::react::NativeWebSocketModuleCxxSpec<WebSocketModule> {
 public:
  WebSocketModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<BlobStore> blobs);
  ~WebSocketModule() override;

  // What BlobModule asks for a socket whose binaryType is 'blob': its binary
  // messages come as Blobs, and a Blob's bytes go out on it.
  void setReceivesBlobs(int socketId, bool receivesBlobs);
  void sendBytes(int socketId, GBytes* bytes);

  void connect(
      facebook::jsi::Runtime& rt,
      std::string url,
      std::optional<facebook::jsi::Array> protocols,
      facebook::jsi::Object options,
      double socketID);
  void send(facebook::jsi::Runtime& rt, std::string message, double socketID);
  void sendBinary(
      facebook::jsi::Runtime& rt,
      std::string base64String,
      double socketID);
  // libsoup sends pings only at an interval, never one on demand.
  void ping(facebook::jsi::Runtime& /*rt*/, double /*socketID*/) {}
  void close(
      facebook::jsi::Runtime& rt,
      double code,
      std::string reason,
      double socketID);

  // The events go out whether JavaScript listens or not.
  void addListener(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*eventName*/) {}
  void removeListeners(facebook::jsi::Runtime& /*rt*/, double /*count*/) {}

 private:
  // The connections on the network thread, which outlive the module until
  // they close.
  std::shared_ptr<WebSocketConnections> connections_;
};

} // namespace rngtk
