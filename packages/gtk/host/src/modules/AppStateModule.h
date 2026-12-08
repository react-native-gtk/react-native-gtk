#pragma once

#include "app/MemoryWarnings.h"
#include "app/Windows.h"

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

// React Native's AppState module, which reports the app's state from its
// windows': active while one has the focus, inactive while one is visible
// without it, as iOS calls an app that does not get input, and background
// while none is visible. Sends appStateDidChange when that changes: at once
// as the app goes to the background, and otherwise once the main loop has
// handled what changed the windows together, so that the app stays active as
// the focus moves from one window to another. Sends memoryWarning as memory
// is low, as iOS does.
class AppStateModule
    : public facebook::react::NativeAppStateCxxSpec<AppStateModule>,
      public Windows::Observer,
      public MemoryWarnings::Observer,
      public std::enable_shared_from_this<AppStateModule> {
 public:
  AppStateModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const Windows> windows)
      : NativeAppStateCxxSpec(std::move(jsInvoker)),
        windows_(std::move(windows)) {}

  facebook::react::AppStateConstants getConstants(facebook::jsi::Runtime& rt);
  void getCurrentAppState(
      facebook::jsi::Runtime& rt,
      const facebook::react::AsyncCallback<facebook::react::AppState>& success,
      facebook::jsi::Function error);
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);

  void windowsChanged(const Windows& windows) override;
  void memoryWarning() override;

 private:
  void reportChange();

  std::shared_ptr<const Windows> windows_;
  // Whether the main loop is to report a change. On the main thread.
  bool changeQueued_ = false;
  // What JavaScript has, once it has read the state: set on its thread, and
  // changed on the main thread.
  std::mutex mutex_;
  std::optional<WindowState::Activity> lastActivity_;
};

} // namespace rngtk
