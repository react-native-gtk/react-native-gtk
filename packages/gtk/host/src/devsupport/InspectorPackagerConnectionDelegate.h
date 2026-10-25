#pragma once

#include <jsinspector-modern/InspectorPackagerConnection.h>
#include <libsoup/soup.h>

#include <chrono>
#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// What React Native's connection to Metro's inspector proxy needs from the
// platform, as iOS's RCTCxxInspectorPackagerConnectionDelegate gives it:
// WebSockets to Metro and delayed callbacks, on the main loop, which is the
// inspector's queue, as iOS's main queue is.
class InspectorPackagerConnectionDelegate
    : public facebook::react::jsinspector_modern::
          InspectorPackagerConnectionDelegate {
 public:
  explicit InspectorPackagerConnectionDelegate(SoupSession* session);
  ~InspectorPackagerConnectionDelegate() override;
  InspectorPackagerConnectionDelegate(
      const InspectorPackagerConnectionDelegate&) = delete;
  InspectorPackagerConnectionDelegate& operator=(
      const InspectorPackagerConnectionDelegate&) = delete;

  std::unique_ptr<facebook::react::jsinspector_modern::IWebSocket>
  connectWebSocket(
      const std::string& url,
      std::weak_ptr<facebook::react::jsinspector_modern::IWebSocketDelegate>
          delegate) override;

  void scheduleCallback(
      std::function<void()> callback,
      std::chrono::milliseconds delayMs) override;

 private:
  SoupSession* session_;
};

} // namespace rngtk
