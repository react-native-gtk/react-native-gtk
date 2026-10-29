#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <functional>
#include <string>

namespace rngtk {

// React Native's DevSettings module, in every build, as Android and iOS have
// it: while the app runs from Metro, it reloads the app and opens the
// debugger; otherwise, and in release builds, it does nothing. The other
// settings have nothing to set on GTK. JavaScript calls it on its thread.
class DevSettingsModule
    : public facebook::react::NativeDevSettingsCxxSpec<DevSettingsModule> {
 public:
  // `reload` and `openDebugger`, if set, may be called on any thread.
  explicit DevSettingsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::function<void()> reload = {},
      std::function<void()> openDebugger = {})
      : NativeDevSettingsCxxSpec(std::move(jsInvoker)),
        reload_(std::move(reload)),
        openDebugger_(std::move(openDebugger)) {}

  void reload(facebook::jsi::Runtime& /*rt*/) {
    if (reload_) {
      reload_();
    }
  }
  void reloadWithReason(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*reason*/) {
    if (reload_) {
      reload_();
    }
  }
  void openDebugger(facebook::jsi::Runtime& /*rt*/) {
    if (openDebugger_) {
      openDebugger_();
    }
  }

  void onFastRefresh(facebook::jsi::Runtime& /*rt*/) {}
  void setHotLoadingEnabled(facebook::jsi::Runtime& /*rt*/, bool /*enabled*/) {}
  void setProfilingEnabled(facebook::jsi::Runtime& /*rt*/, bool /*enabled*/) {}
  void toggleElementInspector(facebook::jsi::Runtime& /*rt*/) {}
  void addMenuItem(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*title*/) {}
  void setIsShakeToShowDevMenuEnabled(
      facebook::jsi::Runtime& /*rt*/,
      bool /*enabled*/) {}
  void addListener(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*eventName*/) {}
  void removeListeners(facebook::jsi::Runtime& /*rt*/, double /*count*/) {}

 private:
  std::function<void()> reload_;
  std::function<void()> openDebugger_;
};

} // namespace rngtk
