#pragma once

#include <libsoup/soup.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// A WebSocket to Metro, on the main loop, as iOS's connections to Metro run
// on its main queue. It connects when created, and closes when destroyed. Its
// callbacks run on the main thread, never after it is destroyed, and may
// destroy it. Main thread only.
class DevServerWebSocket {
 public:
  struct Callbacks {
    std::function<void()> onOpen;
    std::function<void(std::string message)> onMessage;
    // It could not connect.
    std::function<void(const GError* error)> onFailure;
    // It closed, once open.
    std::function<void()> onClose;
  };

  DevServerWebSocket(
      SoupSession* session,
      const std::string& url,
      Callbacks callbacks);
  ~DevServerWebSocket();
  DevServerWebSocket(const DevServerWebSocket&) = delete;
  DevServerWebSocket& operator=(const DevServerWebSocket&) = delete;

  // Sends `message` if connected.
  void send(const std::string& message);

 private:
  struct PendingConnection;

  static void
  onConnected(GObject* session, GAsyncResult* result, gpointer data);
  // Takes the connection, or reports `error`, unless the socket is gone.
  static void connected(
      PendingConnection* pending,
      SoupWebsocketConnection* connection,
      GError* error);
  static void onMessage(
      SoupWebsocketConnection* connection,
      gint type,
      GBytes* message,
      gpointer self);
  static void onClosed(SoupWebsocketConnection* connection, gpointer self);

  Callbacks callbacks_;
  GCancellable* cancellable_;
  SoupWebsocketConnection* connection_{nullptr};
};

} // namespace rngtk
