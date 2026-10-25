#include "devsupport/PackagerConnection.h"

#include <folly/dynamic.h>
#include <folly/json.h>
#include <glog/logging.h>

namespace rngtk {

namespace {

// The version of Metro's message protocol.
constexpr int kProtocolVersion = 2;
constexpr guint kReconnectDelayMs = 2000;

} // namespace

PackagerConnection::PackagerConnection(
    SoupSession* session,
    std::string url,
    std::function<void()> onReload)
    : session_(SOUP_SESSION(g_object_ref(session))),
      url_(std::move(url)),
      onReload_(std::move(onReload)) {
  connect();
}

PackagerConnection::~PackagerConnection() {
  if (reconnectSource_ != 0) {
    g_source_remove(reconnectSource_);
  }
  socket_.reset();
  g_object_unref(session_);
}

void PackagerConnection::connect() {
  socket_ = std::make_unique<DevServerWebSocket>(
      session_,
      url_,
      DevServerWebSocket::Callbacks{
          .onOpen = [this] { reportedFailure_ = false; },
          .onMessage =
              [this](const std::string& message) { handleMessage(message); },
          .onFailure =
              [this](const GError* error) {
                if (!reportedFailure_) {
                  LOG(WARNING)
                      << "Could not connect to Metro at " << url_ << " ("
                      << error->message << "), will silently retry";
                  reportedFailure_ = true;
                }
                reconnectLater();
              },
          .onClose = [this] { reconnectLater(); }});
}

void PackagerConnection::reconnectLater() {
  if (reconnectSource_ != 0) {
    return;
  }
  reconnectSource_ = g_timeout_add_once(
      kReconnectDelayMs,
      [](gpointer self) {
        auto& connection = *static_cast<PackagerConnection*>(self);
        connection.reconnectSource_ = 0;
        connection.connect();
      },
      this);
}

// As Android's JSPackagerClient: notifications run their handler, and
// requests for a method with none get an error.
void PackagerConnection::handleMessage(const std::string& message) {
  folly::dynamic json;
  try {
    json = folly::parseJson(message);
  } catch (const std::exception& error) {
    LOG(ERROR) << "Could not parse Metro's message: " << error.what();
    return;
  }
  if (!json.isObject() || json.getDefault("version", 0) != kProtocolVersion) {
    LOG(ERROR) << "Metro's message has an unsupported protocol version";
    return;
  }
  const auto* methodValue = json.get_ptr("method");
  const std::string method = methodValue != nullptr && methodValue->isString()
      ? methodValue->getString()
      : "";
  const auto* id = json.get_ptr("id");
  if (method == "reload" && id == nullptr) {
    onReload_();
    return;
  }
  LOG(INFO) << "Metro asked for '" << method
            << "', which the host does not handle";
  if (id != nullptr) {
    socket_->send(
        folly::toJson(
            folly::dynamic::object("version", kProtocolVersion)("id", *id)(
                "error", "No request handler for method: " + method)));
  }
}

} // namespace rngtk
