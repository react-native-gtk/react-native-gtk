#include "modules/AppWindowModule.h"

#include "app/AppWindow.h"

#include <rngtk/MainThread.h>

namespace rngtk {

using namespace facebook::react;

namespace {

AppWindowState stateOf(const WindowState& windowState) {
  const auto& metrics = windowState.metrics;
  return {
      .maximized = windowState.placement.maximized,
      .fullscreen = windowState.placement.fullscreen,
      .active = windowState.activity == WindowState::Activity::Active,
      .width = metrics.window.width,
      .height = metrics.window.height,
      .scale = metrics.scale,
      .titleBar = windowState.titleBar,
  };
}

} // namespace

AsyncPromise<int> AppWindowModule::open(
    facebook::jsi::Runtime& rt,
    std::string moduleName,
    AppWindowOpenOptions options) {
  AsyncPromise<int> promise(rt, jsInvoker_);
  const auto pixels = [](std::optional<double> size) -> std::optional<int> {
    if (!size) {
      return std::nullopt;
    }
    return static_cast<int>(*size);
  };
  WindowOptions windowOptions{
      .moduleName = std::move(moduleName),
      .initialProps =
          std::move(options.initialProps).value_or(folly::dynamic::object()),
      .title = options.title.value_or(""),
      .width = pixels(options.width),
      .height = pixels(options.height),
      .titleBar = options.titleBar,
  };
  runOnMainThread(
      [openWindow = openWindow_,
       windowOptions = std::move(windowOptions),
       promise]() mutable { promise.resolve(openWindow(windowOptions)); });
  return promise;
}

std::optional<AppWindowState> AppWindowModule::getState(
    facebook::jsi::Runtime& /*rt*/,
    int rootTag) {
  const auto windowState = windows_->state(rootTag);
  if (!windowState) {
    return std::nullopt;
  }
  auto state = stateOf(*windowState);
  std::scoped_lock lock(mutex_);
  lastStates_.insert_or_assign(rootTag, state);
  return state;
}

void AppWindowModule::changeWindow(
    int rootTag,
    std::function<void(GtkWindow*)> change) {
  runOnMainThread([windows = windows_, rootTag, change = std::move(change)] {
    if (AppWindow* window = windows->window(rootTag)) {
      change(window->window());
    }
  });
}

void AppWindowModule::setTitle(
    facebook::jsi::Runtime& /*rt*/,
    int rootTag,
    const std::string& title) {
  changeWindow(rootTag, [title](GtkWindow* window) {
    gtk_window_set_title(window, title.c_str());
  });
}

void AppWindowModule::close(facebook::jsi::Runtime& /*rt*/, int rootTag) {
  // Through close-request, as the close button.
  changeWindow(rootTag, gtk_window_close);
}

void AppWindowModule::quit(facebook::jsi::Runtime& /*rt*/) {
  runOnMainThread(quit_);
}

void AppWindowModule::setFullscreen(
    facebook::jsi::Runtime& /*rt*/,
    int rootTag,
    bool fullscreen) {
  changeWindow(
      rootTag, fullscreen ? gtk_window_fullscreen : gtk_window_unfullscreen);
}

void AppWindowModule::maximize(facebook::jsi::Runtime& /*rt*/, int rootTag) {
  changeWindow(rootTag, gtk_window_maximize);
}

void AppWindowModule::unmaximize(facebook::jsi::Runtime& /*rt*/, int rootTag) {
  changeWindow(rootTag, gtk_window_unmaximize);
}

void AppWindowModule::minimize(facebook::jsi::Runtime& /*rt*/, int rootTag) {
  changeWindow(rootTag, gtk_window_minimize);
}

// Sends each window's state that changed, with its root tag, and null for
// each window that closed.
void AppWindowModule::windowsChanged(const Windows& windows) {
  std::vector<std::pair<SurfaceId, std::optional<AppWindowState>>> changed;
  {
    std::scoped_lock lock(mutex_);
    std::map<SurfaceId, AppWindowState> states;
    for (const auto& [surfaceId, windowState] : windows.all()) {
      const auto state = stateOf(windowState);
      if (auto last = lastStates_.find(surfaceId);
          last == lastStates_.end() || !(last->second == state)) {
        changed.emplace_back(surfaceId, state);
      }
      states.emplace(surfaceId, state);
    }
    for (const auto& [surfaceId, state] : lastStates_) {
      if (!states.contains(surfaceId)) {
        changed.emplace_back(surfaceId, std::nullopt);
      }
    }
    lastStates_ = std::move(states);
  }
  for (const auto& [surfaceId, state] : changed) {
    emitDeviceEvent(
        "appWindowStateDidChange",
        [rootTag = surfaceId, state, jsInvoker = jsInvoker_](
            facebook::jsi::Runtime& rt,
            std::vector<facebook::jsi::Value>& args) {
          facebook::jsi::Object change(rt);
          change.setProperty(rt, "rootTag", rootTag);
          change.setProperty(rt, "state", bridging::toJs(rt, state, jsInvoker));
          args.emplace_back(std::move(change));
        });
  }
}

} // namespace rngtk
