#include "modules/GtkWindowModule.h"

#include <rngtk/MainThread.h>

namespace rngtk {

using namespace facebook::react;

namespace {

GtkWindowState stateOf(const WindowState& windowState) {
  const auto placement = windowState.placement();
  return {
      .maximized = placement.maximized,
      .fullscreen = placement.fullscreen,
      .active = windowState.activity() == WindowState::Activity::Active,
  };
}

} // namespace

GtkWindowState GtkWindowModule::getState(facebook::jsi::Runtime& /*rt*/) {
  auto state = stateOf(*windowState_);
  std::scoped_lock lock(mutex_);
  lastState_ = state;
  return state;
}

void GtkWindowModule::changeWindow(std::function<void(GtkWindow*)> change) {
  runOnMainThread(
      [window = window_, change = std::move(change)] { change(window); });
}

void GtkWindowModule::setTitle(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& title) {
  changeWindow([title](GtkWindow* window) {
    gtk_window_set_title(window, title.c_str());
  });
}

void GtkWindowModule::close(facebook::jsi::Runtime& /*rt*/) {
  // Through close-request, as the close button.
  changeWindow([](GtkWindow* window) { gtk_window_close(window); });
}

void GtkWindowModule::quit(facebook::jsi::Runtime& /*rt*/) {
  runOnMainThread(quit_);
}

void GtkWindowModule::setFullscreen(
    facebook::jsi::Runtime& /*rt*/,
    bool fullscreen) {
  changeWindow([fullscreen](GtkWindow* window) {
    if (fullscreen) {
      gtk_window_fullscreen(window);
    } else {
      gtk_window_unfullscreen(window);
    }
  });
}

void GtkWindowModule::maximize(facebook::jsi::Runtime& /*rt*/) {
  changeWindow(gtk_window_maximize);
}

void GtkWindowModule::unmaximize(facebook::jsi::Runtime& /*rt*/) {
  changeWindow(gtk_window_unmaximize);
}

void GtkWindowModule::minimize(facebook::jsi::Runtime& /*rt*/) {
  changeWindow(gtk_window_minimize);
}

void GtkWindowModule::windowStateChanged(const WindowState& windowState) {
  const auto state = stateOf(windowState);
  {
    std::scoped_lock lock(mutex_);
    if (state == lastState_) {
      return;
    }
    lastState_ = state;
  }
  emitDeviceEvent(
      "gtkWindowStateDidChange",
      [state, jsInvoker = jsInvoker_](
          facebook::jsi::Runtime& rt, std::vector<facebook::jsi::Value>& args) {
        args.emplace_back(bridging::toJs(rt, state, jsInvoker));
      });
}

} // namespace rngtk
