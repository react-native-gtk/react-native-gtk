#pragma once

#include "app/WindowState.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace facebook::react {

using AppStateConstants = NativeAppStateAppStateConstants<std::string>;

template <>
struct Bridging<AppStateConstants>
    : NativeAppStateAppStateConstantsBridging<AppStateConstants> {};

using AppState = NativeAppStateAppState<std::string>;

template <>
struct Bridging<AppState> : NativeAppStateAppStateBridging<AppState> {};

} // namespace facebook::react

namespace rngtk {

// React Native's AppState module, which reports the window's state: active
// while it has the focus, inactive while it is visible without it, as iOS
// calls an app that does not get input, and background while it is not
// visible. Sends appStateDidChange when that changes.
class AppStateModule
    : public facebook::react::NativeAppStateCxxSpec<AppStateModule>,
      public WindowState::Observer {
 public:
  AppStateModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState)
      : NativeAppStateCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)) {}

  facebook::react::AppStateConstants getConstants(facebook::jsi::Runtime& rt);
  void getCurrentAppState(
      facebook::jsi::Runtime& rt,
      const facebook::react::AsyncCallback<facebook::react::AppState>& success,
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
