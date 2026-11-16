#pragma once

#include <RNGtkPortalsSpec/RNGtkPortalsSpecJSI.h>
#include <react/bridging/Promise.h>

#include <memory>
#include <optional>
#include <string>

namespace facebook::react {

using NotificationContent = NativeNotificationNotificationContent<
    std::string,
    std::optional<std::string>,
    std::optional<std::string>>;

template <>
struct Bridging<NotificationContent>
    : NativeNotificationNotificationContentBridging<NotificationContent> {};

} // namespace facebook::react

namespace rngtk::portals {

// src/NativeNotification.ts: the app's notifications, through libportal's
// Notification portal, on the main thread, where libportal calls back.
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
};

} // namespace rngtk::portals
