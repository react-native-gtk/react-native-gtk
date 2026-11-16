#include "NotificationModule.h"

#include "Portal.h"

#include <rngtk/MainThread.h>

#include <utility>

namespace rngtk::portals {

using namespace facebook;
using namespace facebook::react;

namespace {

// The portal's vardict for a notification.
GVariant* vardict(const NotificationContent& notification) {
  GVariantBuilder builder;
  g_variant_builder_init(&builder, G_VARIANT_TYPE_VARDICT);
  g_variant_builder_add(
      &builder,
      "{sv}",
      "title",
      g_variant_new_string(notification.title.c_str()));
  if (notification.body.has_value()) {
    g_variant_builder_add(
        &builder,
        "{sv}",
        "body",
        g_variant_new_string(notification.body->c_str()));
  }
  if (notification.priority.has_value()) {
    g_variant_builder_add(
        &builder,
        "{sv}",
        "priority",
        g_variant_new_string(notification.priority->c_str()));
  }
  return g_variant_builder_end(&builder);
}

void onAdded(GObject* source, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AsyncPromise<>> promise(static_cast<AsyncPromise<>*>(data));
  GError* error = nullptr;
  if (xdp_portal_add_notification_finish(
          XDP_PORTAL(source), result, &error)) {
    promise->resolve();
  } else {
    promise->reject(Error(portalErrorMessage(error)));
    g_error_free(error);
  }
}

} // namespace

NotificationModule::NotificationModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeNotificationCxxSpec(std::move(jsInvoker)) {}

AsyncPromise<> NotificationModule::add(
    jsi::Runtime& rt,
    const std::string& id,
    NotificationContent notification) {
  AsyncPromise<> promise(rt, jsInvoker_);
  runOnMainThread([promise, id, notification = std::move(notification)] {
    std::string error;
    XdpPortal* instance = portal(error);
    if (instance == nullptr) {
      AsyncPromise<>(promise).reject(Error(error));
      return;
    }
    xdp_portal_add_notification(
        instance,
        id.c_str(),
        vardict(notification),
        XDP_NOTIFICATION_FLAG_NONE,
        nullptr,
        onAdded,
        new AsyncPromise<>(promise));
  });
  return promise;
}

void NotificationModule::remove(jsi::Runtime& /*rt*/, const std::string& id) {
  runOnMainThread([id] {
    std::string error;
    if (XdpPortal* instance = portal(error)) {
      xdp_portal_remove_notification(instance, id.c_str());
    }
  });
}

} // namespace rngtk::portals
