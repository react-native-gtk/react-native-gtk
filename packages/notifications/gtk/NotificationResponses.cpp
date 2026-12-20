#include "NotificationResponses.h"

#include <utility>

namespace rngtk::notifications {

NotificationResponses& NotificationResponses::shared() {
  static NotificationResponses responses;
  return responses;
}

void NotificationResponses::addAction(GtkApplication* application) {
  application_ = application;
  g_autoptr(GSimpleAction) action =
      g_simple_action_new(kActionName, G_VARIANT_TYPE("(sssb)"));
  g_signal_connect(
      action,
      "activate",
      G_CALLBACK(+[](GSimpleAction*, GVariant* target, gpointer) {
        const char* id = nullptr;
        const char* pressed = nullptr;
        const char* data = nullptr;
        gboolean showsWindow = FALSE;
        g_variant_get(target, "(&s&s&sb)", &id, &pressed, &data, &showsWindow);
        shared().respond(
            {.id = id,
             .action = pressed,
             .data = data,
             .showsWindow = showsWindow != FALSE});
      }),
      nullptr);
  g_action_map_add_action(G_ACTION_MAP(application), G_ACTION(action));
}

void NotificationResponses::listen(std::weak_ptr<ResponseListener> listener) {
  listener_ = std::move(listener);
  deliver();
}

void NotificationResponses::respond(NotificationResponse response) {
  // The notification itself and the buttons that say so show the app, as
  // does any press while it has no window, as React runs only with one:
  // activating it makes it. The desktop activates the action with its
  // activation token, which GTK holds while the action runs, so the window
  // takes the focus with it: the application's activate signal runs within
  // the action's activation, where g_application_activate would start one of
  // its own, without the token.
  const bool show = response.showsWindow ||
      gtk_application_get_windows(application_) == nullptr;
  kept_.push_back(std::move(response));
  if (show) {
    g_signal_emit_by_name(application_, "activate");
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

} // namespace rngtk::notifications
