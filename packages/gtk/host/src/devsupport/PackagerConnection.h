#pragma once

#include "devsupport/DevServerWebSocket.h"

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// Metro's messages to the app, as Android's JSPackagerClient receives them:
// reload, when Metro's terminal asks. It connects when created, and while
// Metro is not running, tries again every 2 seconds, as Android's
// ReconnectingWebSocket does. Main thread only.
class PackagerConnection {
 public:
  // `onReload` runs on the main thread.
  PackagerConnection(
      SoupSession* session,
      std::string url,
      std::function<void()> onReload);
  ~PackagerConnection();
  PackagerConnection(const PackagerConnection&) = delete;
  PackagerConnection& operator=(const PackagerConnection&) = delete;

 private:
  void connect();
  void reconnectLater();
  void handleMessage(const std::string& message);

  SoupSession* session_;
  std::string url_;
  std::function<void()> onReload_;
  std::unique_ptr<DevServerWebSocket> socket_;
  // The pending reconnection's source, or 0.
  guint reconnectSource_{0};
  // Whether it said it could not connect, which it says once until it does.
  bool reportedFailure_{false};
};

} // namespace rngtk
