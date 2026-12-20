#pragma once

#include <gtk/gtk.h>

#include <deque>
#include <functional>
#include <memory>
#include <string>

namespace rngtk::notifications {

// The action every notification's actions are, app.<kActionName>, with the
// target (sssb): the notification's ID, 'default' or the button's action, the
// notification's data as JSON, or empty, and whether the press shows the
// app's window.
inline constexpr const char* kActionName = "notifications.response";

// What the user pressed, with the notification's data, and whether it shows
// the app's window.
struct NotificationResponse {
  std::string id;
  std::string action;
  std::string data;
  bool showsWindow = false;
};

// Where responses go: the current React instance's module, once its
// JavaScript listens. Its owner drops it as the module goes.
using ResponseListener = std::function<void(const NotificationResponse&)>;

// The responses to the app's notifications, which outlive React instances:
// the application's action, which the desktop activates, also to start the
// app, and the responses kept until JavaScript listens. Main thread only.
class NotificationResponses {
 public:
  static NotificationResponses& shared();

  // Adds the action to the application, before it runs.
  void addAction(GtkApplication* application);

  // Sends the kept responses to `listener`, then each as it comes, while
  // the listener lives.
  void listen(std::weak_ptr<ResponseListener> listener);

 private:
  void respond(NotificationResponse response);
  void deliver();

  GtkApplication* application_ = nullptr;
  std::weak_ptr<ResponseListener> listener_;
  std::deque<NotificationResponse> kept_;
};

} // namespace rngtk::notifications
