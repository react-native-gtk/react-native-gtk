#include "modules/AppStateModule.h"

namespace rngtk {

using namespace facebook::react;

namespace {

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
  const auto activity = windowState_->activity();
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
  success.call(AppState{.app_state = appState(windowState_->activity())});
}

// JavaScript's listeners are its own; events go to all of them.
void AppStateModule::addListener(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& /*eventName*/) {}

void AppStateModule::removeListeners(
    facebook::jsi::Runtime& /*rt*/,
    double /*count*/) {}

void AppStateModule::windowStateChanged(const WindowState& state) {
  const auto activity = state.activity();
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
