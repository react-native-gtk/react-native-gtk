#include "devsupport/PackagerConnection.h"

#include <folly/dynamic.h>
#include <folly/json.h>
#include <glog/logging.h>

namespace rngtk {

namespace {

constexpr guint kReconnectDelayMs = 2000;

} // namespace

PackagerConnection::PackagerConnection(
    SoupSession* session,
    std::string url,
    Handlers handlers)
    : session_(SOUP_SESSION(g_object_ref(session))),
      url_(std::move(url)),
      handlers_(std::move(handlers)) {
  connect();
}

PackagerConnection::~PackagerConnection() {
  if (reconnectSource_ != 0) {
    g_source_remove(reconnectSource_);
  }
  socket_.reset();
  g_clear_object(&session_);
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

// Metro's terminal sends reload and devMenu.
void PackagerConnection::handleMessage(const std::string& message) {
  folly::dynamic json;
  try {
    json = folly::parseJson(message);
  } catch (const std::exception& error) {
    LOG(ERROR) << "Could not parse Metro's message: " << error.what();
    return;
  }
  const auto* method = json.isObject() ? json.get_ptr("method") : nullptr;
  if (method == nullptr || !method->isString()) {
    return;
  }
  if (*method == "reload") {
    handlers_.onReload();
  } else if (*method == "devMenu") {
    handlers_.onDevMenu();
  } else {
    LOG(INFO) << "Metro asked for '" << method->getString()
              << "', which the host does not handle";
  }
}

} // namespace rngtk
