#include "modules/AppStateModule.h"

#include <glib.h>

#include <algorithm>
#include <utility>

namespace rngtk {

using namespace facebook::react;

namespace {

// The most a window has.
WindowState::Activity activityOf(const Windows& windows) {
  auto activity = WindowState::Activity::Background;
  for (const auto& window : windows.all()) {
    activity = std::min(activity, window.state.activity);
  }
  return activity;
}

std::string appState(WindowState::Activity activity) {
  switch (activity) {
    case WindowState::Activity::Active:
      return "active";
    case WindowState::Activity::Inactive:
      return "inactive";
    case WindowState::Activity::Background:
      return "background";
  }
  return "active";
}

} // namespace

AppStateConstants AppStateModule::getConstants(facebook::jsi::Runtime& /*rt*/) {
  const auto activity = activityOf(*windows_);
  {
    std::scoped_lock lock(mutex_);
    lastActivity_ = activity;
  }
  return AppStateConstants{.initialAppState = appState(activity)};
}

void AppStateModule::getCurrentAppState(
    facebook::jsi::Runtime& /*rt*/,
    const AsyncCallback<AppState>& success,
    facebook::jsi::Function /*error*/) {
  success.call(AppState{.app_state = appState(activityOf(*windows_))});
}

// JavaScript's listeners are its own; events go to all of them.
void AppStateModule::addListener(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& /*eventName*/) {}

void AppStateModule::removeListeners(
    facebook::jsi::Runtime& /*rt*/,
    double /*count*/) {}

void AppStateModule::windowsChanged(const Windows& windows) {
  // The app going to the background is reported at once, as the host waits
  // for JavaScript to have handled it before the app ends.
  if (activityOf(windows) == WindowState::Activity::Background) {
    reportChange();
    return;
  }
  if (std::exchange(changeQueued_, true)) {
    return;
  }
  g_idle_add_full(
      G_PRIORITY_DEFAULT_IDLE,
      [](gpointer data) {
        if (auto self =
                static_cast<std::weak_ptr<AppStateModule>*>(data)->lock()) {
          self->changeQueued_ = false;
          self->reportChange();
        }
        return G_SOURCE_REMOVE;
      },
      new std::weak_ptr<AppStateModule>(weak_from_this()),
      [](gpointer data) {
        delete static_cast<std::weak_ptr<AppStateModule>*>(data);
      });
}

void AppStateModule::reportChange() {
  const auto activity = activityOf(*windows_);
  {
    std::scoped_lock lock(mutex_);
    if (activity == lastActivity_) {
      return;
    }
    lastActivity_ = activity;
  }
  emitDeviceEvent(
      "appStateDidChange",
      [payload = AppState{.app_state = appState(activity)},
       jsInvoker = jsInvoker_](
          facebook::jsi::Runtime& rt, std::vector<facebook::jsi::Value>& args) {
        args.emplace_back(bridging::toJs(rt, payload, jsInvoker));
      });
}

} // namespace rngtk
