#include "NotificationResponses.h"

#include <utility>

namespace rngtk::portals {

NotificationResponses& NotificationResponses::shared() {
  static NotificationResponses responses;
  return responses;
}

void NotificationResponses::addAction(GtkApplication* application) {
  application_ = application;
  GSimpleAction* action =
      g_simple_action_new(kActionName, G_VARIANT_TYPE("(ss)"));
  g_signal_connect(
      action,
      "activate",
      G_CALLBACK(+[](GSimpleAction*, GVariant* target, gpointer) {
        const char* id = nullptr;
        const char* pressed = nullptr;
        g_variant_get(target, "(&s&s)", &id, &pressed);
        shared().respond({.id = id, .action = pressed});
      }),
      nullptr);
  g_action_map_add_action(G_ACTION_MAP(application), G_ACTION(action));
  g_object_unref(action);
}

void NotificationResponses::listen(std::weak_ptr<ResponseListener> listener) {
  listener_ = std::move(listener);
  deliver();
}

void NotificationResponses::respond(NotificationResponse response) {
  // Pressing the notification itself shows the app, as does any press while
  // it has no window, as React runs only with one: activating it makes it.
  const bool show = response.action == "default" ||
      gtk_application_get_windows(application_) == nullptr;
  kept_.push_back(std::move(response));
  if (show) {
    g_application_activate(G_APPLICATION(application_));
  }
  deliver();
}

void NotificationResponses::deliver() {
  auto listener = listener_.lock();
  if (listener == nullptr) {
    return;
  }
  while (!kept_.empty()) {
    (*listener)(kept_.front());
    kept_.pop_front();
  }
}

} // namespace rngtk::portals
