#include "NotificationModule.h"

#include "Portal.h"

#include <rngtk/MainThread.h>

#include <utility>

namespace rngtk::notifications {

using namespace facebook;
using namespace facebook::react;

namespace {

// The portal's vardict for a notification.
GVariant* vardict(
    const std::string& id,
    const NotificationContent& notification) {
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
  // Each action is the app's one action, with what a response says.
  const std::string action = std::string("app.") + kActionName;
  const std::string data = notification.data.value_or("");
  const auto target = [&](const std::string& pressed, bool showsWindow) {
    return g_variant_new(
        "(sssb)", id.c_str(), pressed.c_str(), data.c_str(), showsWindow);
  };
  g_variant_builder_add(
      &builder, "{sv}", "default-action", g_variant_new_string(action.c_str()));
  g_variant_builder_add(
      &builder, "{sv}", "default-action-target", target("default", true));
  if (notification.buttons.has_value()) {
    GVariantBuilder buttons;
    g_variant_builder_init(&buttons, G_VARIANT_TYPE("aa{sv}"));
    for (const auto& button : *notification.buttons) {
      GVariantBuilder entry;
      g_variant_builder_init(&entry, G_VARIANT_TYPE_VARDICT);
      g_variant_builder_add(
          &entry, "{sv}", "label", g_variant_new_string(button.label.c_str()));
      g_variant_builder_add(
          &entry, "{sv}", "action", g_variant_new_string(action.c_str()));
      g_variant_builder_add(
          &entry,
          "{sv}",
          "target",
          target(button.action, button.showsWindow.value_or(false)));
      g_variant_builder_add_value(&buttons, g_variant_builder_end(&entry));
    }
    g_variant_builder_add(
        &builder, "{sv}", "buttons", g_variant_builder_end(&buttons));
  }
  return g_variant_builder_end(&builder);
}

void onAdded(GObject* source, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AsyncPromise<>> promise(static_cast<AsyncPromise<>*>(data));
  g_autoptr(GError) error = nullptr;
  if (xdp_portal_add_notification_finish(XDP_PORTAL(source), result, &error)) {
    promise->resolve();
  } else {
    promise->reject(Error(portalErrorMessage(error)));
  }
}

} // namespace

NotificationModule::NotificationModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeNotificationCxxSpec(std::move(jsInvoker)) {
  // Responses come on the main thread, and go on to the JavaScript thread,
  // where the module emits them if it still lives: the instance's
  // JavaScript thread runs nothing once the instance is gone.
  listener_ = std::make_shared<ResponseListener>();
  *listener_ = [this,
                invoker = jsInvoker_,
                alive = std::weak_ptr<ResponseListener>(listener_)](
                   const NotificationResponse& response) {
    invoker->invokeAsync([this, alive, response] {
      if (alive.lock() != nullptr) {
        emitOnResponse(
            NotificationResponseValue{
                .id = response.id,
                .action = response.action,
                .data = response.data});
      }
    });
  };
}

AsyncPromise<> NotificationModule::add(
    jsi::Runtime& rt,
    const std::string& id,
    NotificationContent notification) {
  AsyncPromise<> promise(rt, jsInvoker_);
  if (notification.buttons.has_value()) {
    for (const auto& button : *notification.buttons) {
      if (button.action == "default") {
        promise.reject(Error(
            "A button's action can't be 'default', which is the notification's own"));
        return promise;
      }
    }
  }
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
        vardict(id, notification),
        XDP_NOTIFICATION_FLAG_NONE,
        nullptr,
        onAdded,
        new AsyncPromise<>(promise));
  });
  return promise;
}

void NotificationModule::startListening(jsi::Runtime& /*rt*/) {
  runOnMainThread([listener = std::weak_ptr<ResponseListener>(listener_)] {
    NotificationResponses::shared().listen(listener);
  });
}

void NotificationModule::remove(jsi::Runtime& /*rt*/, const std::string& id) {
  runOnMainThread([id] {
    std::string error;
    if (XdpPortal* instance = portal(error)) {
      xdp_portal_remove_notification(instance, id.c_str());
    }
  });
}

} // namespace rngtk::notifications
