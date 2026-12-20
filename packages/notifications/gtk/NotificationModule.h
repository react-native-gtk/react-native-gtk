#pragma once

#include "NotificationResponses.h"

#include <RNGtkNotificationsSpec/RNGtkNotificationsSpecJSI.h>
#include <React/Bridging.h>

#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace facebook::react {

using NotificationButton = NativeNotificationNotificationButton<
    std::string,
    std::string,
    std::optional<bool>>;

template <>
struct Bridging<NotificationButton>
    : NativeNotificationNotificationButtonBridging<NotificationButton> {};

using NotificationContent = NativeNotificationContent<
    std::string,
    std::optional<std::string>,
    std::optional<std::string>,
    std::optional<std::vector<NotificationButton>>,
    std::optional<std::string>>;

template <>
struct Bridging<NotificationContent>
    : NativeNotificationContentBridging<NotificationContent> {};

using NotificationResponseValue =
    NativeNotificationPress<std::string, std::string, std::string>;

template <>
struct Bridging<NotificationResponseValue>
    : NativeNotificationPressBridging<NotificationResponseValue> {};

} // namespace facebook::react

namespace rngtk::notifications {

// src/NativeNotification.ts: the app's notifications, through libportal's
// Notification portal, on the main thread, where libportal calls back, and
// what the user pressed, from NotificationResponses, once JavaScript
// listens.
class NotificationModule
    : public facebook::react::NativeNotificationCxxSpec<NotificationModule> {
 public:
  explicit NotificationModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);

  facebook::react::AsyncPromise<> add(
      facebook::jsi::Runtime& rt,
      const std::string& id,
      facebook::react::NotificationContent notification);
  void remove(facebook::jsi::Runtime& rt, const std::string& id);
  void startListening(facebook::jsi::Runtime& rt);

 private:
  // What NotificationResponses sends responses to while the module lives:
  // it emits them on the JavaScript thread.
  std::shared_ptr<ResponseListener> listener_;
};

} // namespace rngtk::notifications
