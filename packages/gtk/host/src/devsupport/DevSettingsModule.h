#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <functional>
#include <string>

namespace rngtk {

using namespace facebook::react;

// React Native's DevSettings module, while the app runs from Metro: it
// reloads the app and opens the debugger. The other settings have nothing to
// set on GTK. JavaScript calls it on its thread.
class DevSettingsModule : public NativeDevSettingsCxxSpec<DevSettingsModule> {
 public:
  // `reload` and `openDebugger` may be called on any thread.
  DevSettingsModule(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::function<void()> reload,
      std::function<void()> openDebugger)
      : NativeDevSettingsCxxSpec(std::move(jsInvoker)),
        reload_(std::move(reload)),
        openDebugger_(std::move(openDebugger)) {}

  void reload(facebook::jsi::Runtime& /*rt*/) {
    reload_();
  }
  void reloadWithReason(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*reason*/) {
    reload_();
  }
  void openDebugger(facebook::jsi::Runtime& /*rt*/) {
    openDebugger_();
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
