// ReactCxxPlatform leaves the HTTP and WebSocket clients to each platform.
// These placeholders do nothing, like Fantom's, until real clients replace
// them. Until then the host can only run bundles from files.

#include <react/http/IHttpClient.h>
#include <react/http/IWebSocketClient.h>

namespace facebook::react {

namespace {

class NoopRequestToken : public http::IRequestToken {
 public:
  void cancel() noexcept override {}
};

class NoopHttpClient : public IHttpClient {
 public:
  std::unique_ptr<http::IRequestToken> sendRequest(
      http::NetworkCallbacks&& /*callbacks*/,
      const std::string& /*method*/,
      const std::string& /*url*/,
      const http::Headers& /*headers*/,
      const http::Body& /*body*/,
      uint32_t /*timeout*/,
      std::optional<std::string> /*loggingId*/) override {
    return std::make_unique<NoopRequestToken>();
  }
};

class NoopWebSocketClient : public IWebSocketClient {
 public:
  void setOnClosedCallback(OnClosedCallback&& /*callback*/) noexcept override {}
  void setOnMessageCallback(
      OnMessageCallback&& /*callback*/) noexcept override {}
  void connect(
      const std::string& /*url*/,
      OnConnectCallback&& /*onConnectCallback*/) override {}
  void close(const std::string& /*reason*/) override {}
  void send(const std::string& /*message*/) override {}
  void ping() override {}
};

} // namespace

HttpClientFactory getHttpClientFactory() {
  return [] { return std::make_unique<NoopHttpClient>(); };
}

WebSocketClientFactory getWebSocketClientFactory() {
  return [] { return std::make_unique<NoopWebSocketClient>(); };
}

} // namespace facebook::react
