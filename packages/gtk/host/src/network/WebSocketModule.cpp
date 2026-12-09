#include "network/WebSocketModule.h"

#include "modules/DeviceEvents.h"
#include "network/InspectorHeaders.h"
#include "network/NetworkThread.h"

#include <react/featureflags/ReactNativeFeatureFlags.h>
#include <react/networking/NetworkReporter.h>

#include <unordered_map>
#include <utility>
#include <vector>

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

namespace {

struct ConnectSpec {
  std::string url;
  std::vector<std::string> protocols;
  std::vector<std::pair<std::string, std::string>> headers;
  // The connection's ID in DevTools' Network panel, which JavaScript gives
  // with the stack that opened it.
  std::string devToolsRequestId;
};

// The Origin Android sends for a WebSocket URL: ws becomes http, wss https.
std::string defaultOrigin(GUri* uri) {
  const char* scheme = g_uri_get_scheme(uri);
  const bool secure = g_ascii_strcasecmp(scheme, "wss") == 0 ||
      g_ascii_strcasecmp(scheme, "https") == 0;
  std::string origin = std::string(secure ? "https" : "http") + "://" +
      (g_uri_get_host(uri) != nullptr ? g_uri_get_host(uri) : "");
  const int port = g_uri_get_port(uri);
  if (port != -1 && port != (secure ? 443 : 80)) {
    origin += ":" + std::to_string(port);
  }
  return origin;
}

} // namespace

// The module's connections, on the network thread, where all of this runs
// but the constructor. It emits the module's events with its call invoker.
class WebSocketConnections
    : public std::enable_shared_from_this<WebSocketConnections> {
 public:
  WebSocketConnections(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::shared_ptr<BlobStore> blobs)
      : jsInvoker_(std::move(jsInvoker)), blobs_(std::move(blobs)) {}

  void connect(int id, ConnectSpec spec);
  void sendText(int id, const std::string& message);
  void sendBinary(int id, GBytes* message);
  void setReceivesBlobs(int id, bool receivesBlobs);
  void close(int id, gushort code, const std::string& reason);
  // Closes every connection without an event, as the module goes.
  void stop();

 private:
  struct Connection {
    ~Connection() {
      if (socket != nullptr) {
        g_signal_handlers_disconnect_by_data(socket, this);
        if (soup_websocket_connection_get_state(socket) ==
            SOUP_WEBSOCKET_STATE_OPEN) {
          soup_websocket_connection_close(
              socket, SOUP_WEBSOCKET_CLOSE_GOING_AWAY, nullptr);
        }
        g_clear_object(&socket);
      }
      g_clear_object(&cancellable);
      g_clear_object(&handshake);
    }

    int id;
    std::weak_ptr<WebSocketConnections> owner;
    GCancellable* cancellable{g_cancellable_new()};
    SoupWebsocketConnection* socket{nullptr};
    // The handshake, whose response DevTools shows.
    SoupMessage* handshake{nullptr};
    // Its ID in DevTools' Network panel, as Android's reports it while
    // fuseboxWebSocketEventsEnabled is on. Empty otherwise.
    std::string devToolsRequestId;
    // An error that ended the connection, which then fails rather than
    // closes.
    std::string error;
    // A close JavaScript asked for while connecting.
    std::optional<std::pair<gushort, std::string>> closeWhileConnecting;
    // Whether binary messages come as Blobs.
    bool receivesBlobs{false};
  };

  static void
  onConnected(GObject* session, GAsyncResult* result, gpointer data);
  static void onMessage(
      SoupWebsocketConnection* socket,
      gint type,
      GBytes* message,
      gpointer connection);
  static void
  onError(SoupWebsocketConnection* socket, GError* error, gpointer connection);
  static void onClosed(SoupWebsocketConnection* socket, gpointer connection);

  // Whether `connection` is still one of the module's.
  bool isCurrent(const std::shared_ptr<Connection>& connection) const;
  void failed(int id, const std::string& message);
  void reportClosed(int id) const;
  void closed(int id, gushort code, const std::string& reason);
  void emit(std::string eventName, DeviceEventArgs argFactory);
  // Tells DevTools of a message the connection sent or received.
  static void reportMessage(
      const Connection& connection,
      GBytes* message,
      bool binary,
      bool received);

  std::shared_ptr<CallInvoker> jsInvoker_;
  std::shared_ptr<BlobStore> blobs_;
  std::unordered_map<int, std::shared_ptr<Connection>> connections_;
  bool stopped_{false};
};

bool WebSocketConnections::isCurrent(
    const std::shared_ptr<Connection>& connection) const {
  auto entry = connections_.find(connection->id);
  return !stopped_ && entry != connections_.end() &&
      entry->second == connection;
}

void WebSocketConnections::connect(int id, ConnectSpec spec) {
  if (stopped_) {
    return;
  }
  g_autoptr(SoupMessage) message = soup_message_new("GET", spec.url.c_str());
  if (message == nullptr) {
    failed(id, "Invalid URL: " + spec.url);
    return;
  }
  std::string origin = defaultOrigin(soup_message_get_uri(message));
  SoupMessageHeaders* headers = soup_message_get_request_headers(message);
  for (const auto& [name, value] : spec.headers) {
    if (g_ascii_strcasecmp(name.c_str(), "origin") == 0) {
      origin = value;
    } else {
      soup_message_headers_append(headers, name.c_str(), value.c_str());
    }
  }
  std::vector<char*> protocols;
  for (auto& protocol : spec.protocols) {
    protocols.push_back(protocol.data());
  }
  protocols.push_back(nullptr);

  auto connection = std::make_shared<Connection>();
  connection->id = id;
  connection->owner = weak_from_this();
  connection->handshake = SOUP_MESSAGE(g_object_ref(message));
  connections_[id] = connection;
  if (ReactNativeFeatureFlags::fuseboxWebSocketEventsEnabled()) {
    g_autofree gchar* uuid = g_uuid_string_random();
    connection->devToolsRequestId =
        spec.devToolsRequestId.empty() ? uuid : spec.devToolsRequestId;
    auto& reporter = NetworkReporter::getInstance();
    reporter.reportWebSocketCreated(connection->devToolsRequestId, spec.url);
    reporter.reportWebSocketWillSendHandshakeRequest(
        connection->devToolsRequestId, inspectorHeaders(headers));
  }
  // The connection lasts until the handshake ends, even if the module goes.
  soup_session_websocket_connect_async(
      NetworkThread::session(),
      message,
      origin.c_str(),
      spec.protocols.empty() ? nullptr : protocols.data(),
      G_PRIORITY_DEFAULT,
      connection->cancellable,
      onConnected,
      new std::shared_ptr<Connection>(connection));
}

void WebSocketConnections::onConnected(
    GObject* session,
    GAsyncResult* result,
    gpointer data) {
  std::unique_ptr<std::shared_ptr<Connection>> holder{
      static_cast<std::shared_ptr<Connection>*>(data)};
  auto connection = *holder;
  g_autoptr(GError) error = nullptr;
  SoupWebsocketConnection* socket = soup_session_websocket_connect_finish(
      SOUP_SESSION(session), result, &error);
  auto owner = connection->owner.lock();
  const bool current = owner && owner->isCurrent(connection);
  if (socket == nullptr) {
    // Cancelled as JavaScript closed it while connecting, or as the module
    // went.
    if (current && connection->closeWhileConnecting) {
      const auto [code, reason] = *connection->closeWhileConnecting;
      owner->closed(connection->id, code, reason);
    } else if (current) {
      owner->failed(connection->id, error->message);
    }
    return;
  }
  // Closed when the connection goes, if the module has gone.
  connection->socket = socket;
  if (!current) {
    return;
  }
  if (!connection->devToolsRequestId.empty()) {
    NetworkReporter::getInstance().reportWebSocketHandshakeResponseReceived(
        connection->devToolsRequestId,
        static_cast<uint16_t>(soup_message_get_status(connection->handshake)),
        inspectorHeaders(
            soup_message_get_response_headers(connection->handshake)));
  }
  // libsoup limits incoming messages to 128 KiB by default. 0 is no limit,
  // as on Android and iOS.
  soup_websocket_connection_set_max_incoming_payload_size(socket, 0);
  g_signal_connect(socket, "message", G_CALLBACK(onMessage), connection.get());
  g_signal_connect(socket, "error", G_CALLBACK(onError), connection.get());
  g_signal_connect(socket, "closed", G_CALLBACK(onClosed), connection.get());
  // Closed as JavaScript asked, which the closed signal reports.
  if (connection->closeWhileConnecting) {
    const auto& [code, reason] = *connection->closeWhileConnecting;
    soup_websocket_connection_close(socket, code, reason.c_str());
    return;
  }
  const char* protocol = soup_websocket_connection_get_protocol(socket);
  owner->emit(
      "websocketOpen",
      [id = connection->id, protocol = std::string(protocol ? protocol : "")](
          jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        jsi::Object event(rt);
        event.setProperty(rt, "id", id);
        event.setProperty(
            rt, "protocol", jsi::String::createFromUtf8(rt, protocol));
        args.emplace_back(std::move(event));
      });
}

void WebSocketConnections::onMessage(
    SoupWebsocketConnection* /*socket*/,
    gint type,
    GBytes* message,
    gpointer data) {
  auto& connection = *static_cast<Connection*>(data);
  auto owner = connection.owner.lock();
  if (!owner) {
    return;
  }
  reportMessage(connection, message, type == SOUP_WEBSOCKET_DATA_BINARY, true);
  if (type == SOUP_WEBSOCKET_DATA_BINARY && connection.receivesBlobs) {
    owner->emit(
        "websocketMessage",
        [id = connection.id,
         blobId = owner->blobs_->add(message),
         size = g_bytes_get_size(message)](
            jsi::Runtime& rt, std::vector<jsi::Value>& args) {
          jsi::Object blob(rt);
          blob.setProperty(
              rt, "blobId", jsi::String::createFromUtf8(rt, blobId));
          blob.setProperty(rt, "offset", 0);
          blob.setProperty(rt, "size", static_cast<double>(size));
          jsi::Object event(rt);
          event.setProperty(rt, "id", id);
          event.setProperty(rt, "type", "blob");
          event.setProperty(rt, "data", std::move(blob));
          args.emplace_back(std::move(event));
        });
    return;
  }
  gsize size = 0;
  const auto* bytes =
      static_cast<const char*>(g_bytes_get_data(message, &size));
  std::string text;
  const char* messageType = "text";
  if (type == SOUP_WEBSOCKET_DATA_TEXT) {
    text.assign(bytes, size);
  } else {
    g_autofree gchar* encoded =
        g_base64_encode(reinterpret_cast<const guchar*>(bytes), size);
    text = encoded;
    messageType = "binary";
  }
  owner->emit(
      "websocketMessage",
      [id = connection.id, messageType, text = std::move(text)](
          jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        jsi::Object event(rt);
        event.setProperty(rt, "id", id);
        event.setProperty(rt, "type", messageType);
        event.setProperty(rt, "data", jsi::String::createFromUtf8(rt, text));
        args.emplace_back(std::move(event));
      });
}

void WebSocketConnections::onError(
    SoupWebsocketConnection* /*socket*/,
    GError* error,
    gpointer data) {
  static_cast<Connection*>(data)->error = error->message;
}

void WebSocketConnections::onClosed(
    SoupWebsocketConnection* socket,
    gpointer data) {
  auto& connection = *static_cast<Connection*>(data);
  auto owner = connection.owner.lock();
  if (!owner) {
    return;
  }
  if (!connection.error.empty()) {
    owner->failed(connection.id, connection.error);
    return;
  }
  const char* reason = soup_websocket_connection_get_close_data(socket);
  owner->closed(
      connection.id,
      soup_websocket_connection_get_close_code(socket),
      reason != nullptr ? reason : "");
}

void WebSocketConnections::sendText(int id, const std::string& message) {
  auto entry = connections_.find(id);
  if (entry != connections_.end() && entry->second->socket != nullptr) {
    g_autoptr(GBytes) bytes =
        g_bytes_new_static(message.data(), message.size());
    reportMessage(*entry->second, bytes, false, false);
    soup_websocket_connection_send_text(entry->second->socket, message.c_str());
  }
}

void WebSocketConnections::sendBinary(int id, GBytes* message) {
  auto entry = connections_.find(id);
  if (entry != connections_.end() && entry->second->socket != nullptr) {
    reportMessage(*entry->second, message, true, false);
    gsize size = 0;
    const void* data = g_bytes_get_data(message, &size);
    soup_websocket_connection_send_binary(entry->second->socket, data, size);
  }
}

void WebSocketConnections::setReceivesBlobs(int id, bool receivesBlobs) {
  if (auto entry = connections_.find(id); entry != connections_.end()) {
    entry->second->receivesBlobs = receivesBlobs;
  }
}

void WebSocketConnections::close(
    int id,
    gushort code,
    const std::string& reason) {
  auto entry = connections_.find(id);
  if (entry == connections_.end()) {
    return;
  }
  auto& connection = *entry->second;
  if (connection.socket == nullptr) {
    connection.closeWhileConnecting.emplace(code, reason);
    g_cancellable_cancel(connection.cancellable);
  } else if (
      soup_websocket_connection_get_state(connection.socket) ==
      SOUP_WEBSOCKET_STATE_OPEN) {
    soup_websocket_connection_close(connection.socket, code, reason.c_str());
  }
}

void WebSocketConnections::stop() {
  stopped_ = true;
  for (auto& [id, connection] : connections_) {
    g_cancellable_cancel(connection->cancellable);
  }
  connections_.clear();
}

void WebSocketConnections::reportMessage(
    const Connection& connection,
    GBytes* message,
    bool binary,
    bool received) {
  auto& reporter = NetworkReporter::getInstance();
  if (connection.devToolsRequestId.empty() || !reporter.isDebuggingEnabled()) {
    return;
  }
  gsize size = 0;
  const auto* data = static_cast<const char*>(g_bytes_get_data(message, &size));
  std::string payload;
  if (binary) {
    g_autofree gchar* encoded =
        g_base64_encode(reinterpret_cast<const guchar*>(data), size);
    payload = encoded;
  } else {
    payload.assign(data, size);
  }
  if (received) {
    reporter.reportWebSocketMessageReceived(
        connection.devToolsRequestId, payload, binary);
  } else {
    reporter.reportWebSocketMessageSent(
        connection.devToolsRequestId, payload, binary);
  }
}

void WebSocketConnections::reportClosed(int id) const {
  auto entry = connections_.find(id);
  if (entry != connections_.end() &&
      !entry->second->devToolsRequestId.empty()) {
    NetworkReporter::getInstance().reportWebSocketClosed(
        entry->second->devToolsRequestId);
  }
}

void WebSocketConnections::failed(int id, const std::string& message) {
  reportClosed(id);
  emit(
      "websocketFailed",
      [id, message](jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        jsi::Object event(rt);
        event.setProperty(rt, "id", id);
        event.setProperty(
            rt, "message", jsi::String::createFromUtf8(rt, message));
        args.emplace_back(std::move(event));
      });
  connections_.erase(id);
}

void WebSocketConnections::closed(
    int id,
    gushort code,
    const std::string& reason) {
  reportClosed(id);
  emit(
      "websocketClosed",
      [id, code, reason](jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        jsi::Object event(rt);
        event.setProperty(rt, "id", id);
        event.setProperty(rt, "code", static_cast<int>(code));
        event.setProperty(
            rt, "reason", jsi::String::createFromUtf8(rt, reason));
        args.emplace_back(std::move(event));
      });
  connections_.erase(id);
}

void WebSocketConnections::emit(
    std::string eventName,
    DeviceEventArgs argFactory) {
  if (!stopped_) {
    emitDeviceEvent(jsInvoker_, std::move(eventName), std::move(argFactory));
  }
}

WebSocketModule::WebSocketModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<BlobStore> blobs)
    : NativeWebSocketModuleCxxSpec(jsInvoker),
      connections_(
          std::make_shared<WebSocketConnections>(
              std::move(jsInvoker),
              std::move(blobs))) {}

void WebSocketModule::setReceivesBlobs(int socketId, bool receivesBlobs) {
  NetworkThread::post([connections = connections_, socketId, receivesBlobs] {
    connections->setReceivesBlobs(socketId, receivesBlobs);
  });
}

void WebSocketModule::sendBytes(int socketId, GBytes* bytes) {
  // Released with the task, whether it runs or not.
  NetworkThread::post(
      [connections = connections_,
       socketId,
       bytes = std::shared_ptr<GBytes>(g_bytes_ref(bytes), g_bytes_unref)] {
        connections->sendBinary(socketId, bytes.get());
      });
}

WebSocketModule::~WebSocketModule() {
  NetworkThread::post([connections = connections_] { connections->stop(); });
}

void WebSocketModule::connect(
    jsi::Runtime& rt,
    std::string url,
    std::optional<jsi::Array> protocols,
    jsi::Object options,
    double socketID) {
  ConnectSpec spec{.url = std::move(url)};
  if (protocols) {
    for (size_t i = 0; i < protocols->size(rt); i++) {
      spec.protocols.push_back(
          protocols->getValueAtIndex(rt, i).toString(rt).utf8(rt));
    }
  }
  auto devToolsRequestId =
      options.getProperty(rt, "unstable_devToolsRequestId");
  if (devToolsRequestId.isString()) {
    spec.devToolsRequestId = devToolsRequestId.getString(rt).utf8(rt);
  }
  auto headers = options.getProperty(rt, "headers");
  if (headers.isObject()) {
    auto object = headers.asObject(rt);
    auto names = object.getPropertyNames(rt);
    for (size_t i = 0; i < names.size(rt); i++) {
      auto name = names.getValueAtIndex(rt, i).asString(rt);
      spec.headers.emplace_back(
          name.utf8(rt), object.getProperty(rt, name).toString(rt).utf8(rt));
    }
  }
  NetworkThread::post([connections = connections_,
                       id = static_cast<int>(socketID),
                       spec = std::move(spec)]() mutable {
    connections->connect(id, std::move(spec));
  });
}

void WebSocketModule::send(
    jsi::Runtime& /*rt*/,
    std::string message,
    double socketID) {
  NetworkThread::post(
      [connections = connections_,
       id = static_cast<int>(socketID),
       message = std::move(message)] { connections->sendText(id, message); });
}

void WebSocketModule::sendBinary(
    jsi::Runtime& /*rt*/,
    std::string base64String,
    double socketID) {
  gsize length = 0;
  guchar* data = g_base64_decode(base64String.c_str(), &length);
  NetworkThread::post([connections = connections_,
                       id = static_cast<int>(socketID),
                       message = std::shared_ptr<GBytes>(
                           g_bytes_new_take(data, length), g_bytes_unref)] {
    connections->sendBinary(id, message.get());
  });
}

void WebSocketModule::close(
    jsi::Runtime& /*rt*/,
    double code,
    std::string reason,
    double socketID) {
  NetworkThread::post(
      [connections = connections_,
       id = static_cast<int>(socketID),
       code = static_cast<gushort>(code),
       reason = std::move(reason)] { connections->close(id, code, reason); });
}

} // namespace rngtk
