#include "devsupport/InspectorPackagerConnectionDelegate.h"

#include "devsupport/DevServerWebSocket.h"
#include "runtime/MainThread.h"

#include <cerrno>
#include <optional>

namespace rngtk {

using namespace facebook::react::jsinspector_modern;

namespace {

// A WebSocket to Metro's inspector proxy, which tells its delegate what
// happens to it on the main loop.
class WebSocket : public IWebSocket {
 public:
  WebSocket(
      SoupSession* session,
      const std::string& url,
      std::weak_ptr<IWebSocketDelegate> delegate)
      : socket_(
            std::make_shared<DevServerWebSocket>(
                session,
                url,
                DevServerWebSocket::Callbacks{
                    .onOpen =
                        [delegate] {
                          if (auto strongDelegate = delegate.lock()) {
                            strongDelegate->didOpen();
                          }
                        },
                    .onMessage =
                        [delegate](const std::string& message) {
                          if (auto strongDelegate = delegate.lock()) {
                            strongDelegate->didReceiveMessage(message);
                          }
                        },
                    .onFailure =
                        [delegate](const GError* error) {
                          if (auto strongDelegate = delegate.lock()) {
                            // Metro not running is expected, and not logged.
                            strongDelegate->didFailWithError(
                                g_error_matches(
                                    error,
                                    G_IO_ERROR,
                                    G_IO_ERROR_CONNECTION_REFUSED)
                                    ? std::optional<int>(ECONNREFUSED)
                                    : std::nullopt,
                                error->message);
                          }
                        },
                    .onClose =
                        [delegate] {
                          if (auto strongDelegate = delegate.lock()) {
                            strongDelegate->didClose();
                          }
                        }})) {}

  // Any thread.
  void send(std::string_view message) override {
    runOnMainThread(
        [weakSocket = std::weak_ptr(socket_), message = std::string(message)] {
          if (auto socket = weakSocket.lock()) {
            socket->send(message);
          }
        });
  }

 private:
  std::shared_ptr<DevServerWebSocket> socket_;
};

} // namespace

InspectorPackagerConnectionDelegate::InspectorPackagerConnectionDelegate(
    SoupSession* session)
    : session_(SOUP_SESSION(g_object_ref(session))) {}

InspectorPackagerConnectionDelegate::~InspectorPackagerConnectionDelegate() {
  g_clear_object(&session_);
}

std::unique_ptr<IWebSocket>
InspectorPackagerConnectionDelegate::connectWebSocket(
    const std::string& url,
    std::weak_ptr<IWebSocketDelegate> delegate) {
  return std::make_unique<WebSocket>(session_, url, std::move(delegate));
}

void InspectorPackagerConnectionDelegate::scheduleCallback(
    std::function<void()> callback,
    std::chrono::milliseconds delayMs) {
  using Callback = std::function<void()>;
  g_timeout_add_full(
      G_PRIORITY_DEFAULT,
      static_cast<guint>(delayMs.count()),
      [](gpointer data) {
        (*static_cast<Callback*>(data))();
        return G_SOURCE_REMOVE;
      },
      new Callback(std::move(callback)),
      [](gpointer data) { delete static_cast<Callback*>(data); });
}

} // namespace rngtk
