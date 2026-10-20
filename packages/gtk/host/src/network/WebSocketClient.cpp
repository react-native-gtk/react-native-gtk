// The WebSocket client React Native uses for the WebSocket API, Fast Refresh,
// Metro's reload messages and the debugger, built on libsoup.
// ReactCxxPlatform declares getWebSocketClientFactory() and leaves it to each
// platform. Callbacks run on the network thread, never after the client is
// destroyed.

#include "network/NetworkThread.h"

#include <glog/logging.h>
#include <react/http/IWebSocketClient.h>

#include <memory>

namespace facebook::react {

namespace {

// A connection's state. Network thread only.
struct Connection {
  ~Connection() {
    g_object_unref(cancellable);
  }

  IWebSocketClient::OnConnectCallback onConnect;
  IWebSocketClient::OnClosedCallback onClosed;
  IWebSocketClient::OnMessageCallback onMessage;
  GCancellable* cancellable{g_cancellable_new()};
  SoupWebsocketConnection* connection{nullptr};
};

using ConnectionPtr = std::shared_ptr<Connection>;

void onMessage(
    SoupWebsocketConnection* /*connection*/,
    gint /*type*/,
    GBytes* message,
    gpointer data) {
  auto& connection = *static_cast<Connection*>(data);
  if (connection.onMessage) {
    gsize size = 0;
    const auto* bytes =
        static_cast<const char*>(g_bytes_get_data(message, &size));
    connection.onMessage(std::string(bytes, size));
  }
}

void onClosed(SoupWebsocketConnection* connection, gpointer data) {
  auto& state = *static_cast<Connection*>(data);
  if (state.onClosed) {
    const char* reason = soup_websocket_connection_get_close_data(connection);
    state.onClosed(reason != nullptr ? reason : "");
  }
}

void onError(
    SoupWebsocketConnection* /*connection*/,
    GError* error,
    gpointer /*data*/) {
  LOG(WARNING) << "WebSocket error: " << error->message;
}

void onConnected(GObject* session, GAsyncResult* result, gpointer data) {
  std::unique_ptr<ConnectionPtr> holder{static_cast<ConnectionPtr*>(data)};
  auto& state = **holder;
  GError* error = nullptr;
  SoupWebsocketConnection* connection = soup_session_websocket_connect_finish(
      SOUP_SESSION(session), result, &error);
  if (connection == nullptr) {
    // Destroying the client cancels the connection without a callback.
    if (!g_error_matches(error, G_IO_ERROR, G_IO_ERROR_CANCELLED) &&
        state.onConnect) {
      state.onConnect(false, error->message);
    }
    g_error_free(error);
    return;
  }

  // The client was destroyed while connecting.
  if (g_cancellable_is_cancelled(state.cancellable)) {
    soup_websocket_connection_close(
        connection, SOUP_WEBSOCKET_CLOSE_GOING_AWAY, nullptr);
    g_object_unref(connection);
    return;
  }

  state.connection = connection;
  // libsoup limits incoming messages to 128 KiB by default, which Fast
  // Refresh updates exceed. 0 is no limit.
  soup_websocket_connection_set_max_incoming_payload_size(connection, 0);
  // The signals stop when the client is destroyed, before the state goes.
  g_signal_connect(connection, "message", G_CALLBACK(onMessage), &state);
  g_signal_connect(connection, "closed", G_CALLBACK(onClosed), &state);
  g_signal_connect(connection, "error", G_CALLBACK(onError), &state);
  if (state.onConnect) {
    state.onConnect(true, "Connected");
  }
}

class WebSocketClient : public IWebSocketClient {
 public:
  ~WebSocketClient() override {
    // After this, no callback runs: they only run on the network thread.
    rngtk::NetworkThread::postAndWait([connection = connection_] {
      connection->onConnect = nullptr;
      connection->onClosed = nullptr;
      connection->onMessage = nullptr;
      g_cancellable_cancel(connection->cancellable);
      if (auto* socket = connection->connection) {
        g_signal_handlers_disconnect_by_data(socket, connection.get());
        if (soup_websocket_connection_get_state(socket) ==
            SOUP_WEBSOCKET_STATE_OPEN) {
          soup_websocket_connection_close(
              socket, SOUP_WEBSOCKET_CLOSE_NORMAL, nullptr);
        }
        g_object_unref(socket);
        connection->connection = nullptr;
      }
    });
  }

  void setOnClosedCallback(OnClosedCallback&& callback) noexcept override {
    rngtk::NetworkThread::post(
        [connection = connection_, callback = std::move(callback)]() mutable {
          connection->onClosed = std::move(callback);
        });
  }

  void setOnMessageCallback(OnMessageCallback&& callback) noexcept override {
    rngtk::NetworkThread::post(
        [connection = connection_, callback = std::move(callback)]() mutable {
          connection->onMessage = std::move(callback);
        });
  }

  void connect(const std::string& url, OnConnectCallback&& callback) override {
    rngtk::NetworkThread::post([connection = connection_,
                                url,
                                callback = std::move(callback)]() mutable {
      connection->onConnect = std::move(callback);
      // libsoup takes the HTTP URL the WebSocket handshake starts with.
      std::string httpUrl = url;
      if (httpUrl.starts_with("ws://")) {
        httpUrl.replace(0, 2, "http");
      } else if (httpUrl.starts_with("wss://")) {
        httpUrl.replace(0, 3, "https");
      }
      SoupMessage* message = soup_message_new("GET", httpUrl.c_str());
      if (message == nullptr) {
        if (connection->onConnect) {
          connection->onConnect(false, "Invalid URL: " + url);
        }
        return;
      }
      soup_session_websocket_connect_async(
          rngtk::NetworkThread::session(),
          message,
          /*origin=*/nullptr,
          /*protocols=*/nullptr,
          G_PRIORITY_DEFAULT,
          connection->cancellable,
          onConnected,
          new ConnectionPtr(connection));
      g_object_unref(message);
    });
  }

  void close(const std::string& reason) override {
    rngtk::NetworkThread::post([connection = connection_, reason] {
      if (connection->connection != nullptr &&
          soup_websocket_connection_get_state(connection->connection) ==
              SOUP_WEBSOCKET_STATE_OPEN) {
        soup_websocket_connection_close(
            connection->connection,
            SOUP_WEBSOCKET_CLOSE_NORMAL,
            reason.c_str());
      }
    });
  }

  void send(const std::string& message) override {
    rngtk::NetworkThread::post([connection = connection_, message] {
      if (connection->connection != nullptr &&
          soup_websocket_connection_get_state(connection->connection) ==
              SOUP_WEBSOCKET_STATE_OPEN) {
        soup_websocket_connection_send_text(
            connection->connection, message.c_str());
      } else {
        LOG(WARNING) << "WebSocket message sent while not connected";
      }
    });
  }

  void ping() override {
    // libsoup has no call to send a ping; it can only send them periodically.
  }

 private:
  ConnectionPtr connection_{std::make_shared<Connection>()};
};

} // namespace

WebSocketClientFactory getWebSocketClientFactory() {
  return [] { return std::make_unique<WebSocketClient>(); };
}

} // namespace facebook::react
