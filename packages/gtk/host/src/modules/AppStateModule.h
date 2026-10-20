#pragma once

#include "WindowState.h"

// For the AppState types and their bridging.
#include <react/coremodules/AppStateModule.h>

#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace rngtk {

using namespace facebook::react;

// Replaces ReactCxxPlatform's AppState module, which reports no state.
// Reports the window's: active while it has the focus, inactive while it is
// visible without it, as iOS calls an app that does not get input, and
// background while it is not visible. Sends appStateDidChange when that
// changes.
class AppStateModule : public NativeAppStateCxxSpec<AppStateModule>,
                       public WindowState::Observer {
 public:
  AppStateModule(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState)
      : NativeAppStateCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)) {}

  AppStateConstants getConstants(facebook::jsi::Runtime& rt);
  void getCurrentAppState(
      facebook::jsi::Runtime& rt,
      const AsyncCallback<AppState>& success,
      facebook::jsi::Function error);
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);

  void windowStateChanged(const WindowState& state) override;

 private:
  std::shared_ptr<const WindowState> windowState_;
  // What JavaScript has: read on its thread, changed on the main thread.
  std::mutex mutex_;
  std::optional<WindowState::Activity> lastActivity_;
};

} // namespace rngtk
