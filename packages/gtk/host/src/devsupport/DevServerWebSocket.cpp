#include "devsupport/DevServerWebSocket.h"

namespace rngtk {

// What the connection's callback needs: the cancellable tells whether the
// socket is still there.
struct DevServerWebSocket::PendingConnection {
  DevServerWebSocket* socket;
  GCancellable* cancellable;
};

DevServerWebSocket::DevServerWebSocket(
    SoupSession* session,
    const std::string& url,
    Callbacks callbacks)
    : callbacks_(std::move(callbacks)), cancellable_(g_cancellable_new()) {
  // libsoup takes the HTTP URL the WebSocket handshake starts with.
  std::string httpUrl = url;
  if (httpUrl.starts_with("ws://")) {
    httpUrl.replace(0, 2, "http");
  } else if (httpUrl.starts_with("wss://")) {
    httpUrl.replace(0, 3, "https");
  }
  auto* pending = new PendingConnection{
      .socket = this, .cancellable = G_CANCELLABLE(g_object_ref(cancellable_))};
  SoupMessage* message = soup_message_new("GET", httpUrl.c_str());
  if (message == nullptr) {
    // Fails as connecting does, from the main loop.
    g_idle_add_once(
        [](gpointer data) {
          connected(
              static_cast<PendingConnection*>(data),
              nullptr,
              g_error_new_literal(
                  G_IO_ERROR, G_IO_ERROR_INVALID_ARGUMENT, "Invalid URL"));
        },
        pending);
    return;
  }
  soup_session_websocket_connect_async(
      session,
      message,
      /*origin=*/nullptr,
      /*protocols=*/nullptr,
      G_PRIORITY_DEFAULT,
      cancellable_,
      onConnected,
      pending);
  g_object_unref(message);
}

DevServerWebSocket::~DevServerWebSocket() {
  g_cancellable_cancel(cancellable_);
  g_object_unref(cancellable_);
  if (connection_ != nullptr) {
    g_signal_handlers_disconnect_by_data(connection_, this);
    if (soup_websocket_connection_get_state(connection_) ==
        SOUP_WEBSOCKET_STATE_OPEN) {
      soup_websocket_connection_close(
          connection_, SOUP_WEBSOCKET_CLOSE_NORMAL, "End of session");
    }
    g_object_unref(connection_);
  }
}

void DevServerWebSocket::send(const std::string& message) {
  if (connection_ != nullptr &&
      soup_websocket_connection_get_state(connection_) ==
          SOUP_WEBSOCKET_STATE_OPEN) {
    soup_websocket_connection_send_text(connection_, message.c_str());
  }
}

void DevServerWebSocket::onConnected(
    GObject* session,
    GAsyncResult* result,
    gpointer data) {
  GError* error = nullptr;
  SoupWebsocketConnection* connection = soup_session_websocket_connect_finish(
      SOUP_SESSION(session), result, &error);
  connected(static_cast<PendingConnection*>(data), connection, error);
}

void DevServerWebSocket::connected(
    PendingConnection* pendingConnection,
    SoupWebsocketConnection* connection,
    GError* error) {
  std::unique_ptr<PendingConnection> pending{pendingConnection};
  const bool destroyed = g_cancellable_is_cancelled(pending->cancellable);
  g_object_unref(pending->cancellable);
  if (destroyed) {
    if (connection != nullptr) {
      soup_websocket_connection_close(
          connection, SOUP_WEBSOCKET_CLOSE_GOING_AWAY, nullptr);
      g_object_unref(connection);
    }
    g_clear_error(&error);
    return;
  }
  auto& socket = *pending->socket;
  if (connection == nullptr) {
    // A copy, as the callback may destroy the socket, and its callbacks.
    if (auto onFailure = socket.callbacks_.onFailure) {
      onFailure(error);
    }
    g_error_free(error);
    return;
  }
  socket.connection_ = connection;
  // libsoup limits incoming messages to 128 KiB by default, which the
  // debugger's exceed. 0 is no limit.
  soup_websocket_connection_set_max_incoming_payload_size(connection, 0);
  g_signal_connect(connection, "message", G_CALLBACK(onMessage), &socket);
  g_signal_connect(connection, "closed", G_CALLBACK(onClosed), &socket);
  if (auto onOpen = socket.callbacks_.onOpen) {
    onOpen();
  }
}

void DevServerWebSocket::onMessage(
    SoupWebsocketConnection* /*connection*/,
    gint type,
    GBytes* message,
    gpointer self) {
  auto onMessage = static_cast<DevServerWebSocket*>(self)->callbacks_.onMessage;
  if (type != SOUP_WEBSOCKET_DATA_TEXT || !onMessage) {
    return;
  }
  gsize size = 0;
  const auto* bytes =
      static_cast<const char*>(g_bytes_get_data(message, &size));
  onMessage(std::string(bytes, size));
}

void DevServerWebSocket::onClosed(
    SoupWebsocketConnection* /*connection*/,
    gpointer self) {
  if (auto onClose =
          static_cast<DevServerWebSocket*>(self)->callbacks_.onClose) {
    onClose();
  }
}

} // namespace rngtk
