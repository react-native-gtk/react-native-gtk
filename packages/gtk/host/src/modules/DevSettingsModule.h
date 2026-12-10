#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <functional>
#include <string>

namespace rngtk {

// React Native's DevSettings module, in every build, as Android and iOS have
// it: in development builds, it reloads the app, shows the Element Inspector,
// adds the app's items to the dev menu and, while the app runs from Metro,
// opens the debugger and turns Fast Refresh on and off; in release builds, it
// does nothing. The other settings have nothing to set on GTK. JavaScript calls
// it on its thread.
class DevSettingsModule
    : public facebook::react::NativeDevSettingsCxxSpec<DevSettingsModule> {
 public:
  // What the module does, each if set. Any thread calls them.
  struct Actions {
    std::function<void()> reload;
    std::function<void()> openDebugger;
    std::function<void()> toggleElementInspector;
    std::function<void(bool enabled)> setHotLoadingEnabled;
    std::function<void(std::string title)> addMenuItem;
  };

  explicit DevSettingsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      Actions actions = {})
      : NativeDevSettingsCxxSpec(std::move(jsInvoker)),
        actions_(std::move(actions)) {}

  void reload(facebook::jsi::Runtime& /*rt*/) {
    run(actions_.reload);
  }
  void reloadWithReason(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*reason*/) {
    run(actions_.reload);
  }
  void openDebugger(facebook::jsi::Runtime& /*rt*/) {
    run(actions_.openDebugger);
  }
  void toggleElementInspector(facebook::jsi::Runtime& /*rt*/) {
    run(actions_.toggleElementInspector);
  }
  void setHotLoadingEnabled(facebook::jsi::Runtime& /*rt*/, bool enabled) {
    run(actions_.setHotLoadingEnabled, enabled);
  }
  void addMenuItem(facebook::jsi::Runtime& /*rt*/, std::string title) {
    run(actions_.addMenuItem, std::move(title));
  }

  void onFastRefresh(facebook::jsi::Runtime& /*rt*/) {}
  void setProfilingEnabled(facebook::jsi::Runtime& /*rt*/, bool /*enabled*/) {}
  void setIsShakeToShowDevMenuEnabled(
      facebook::jsi::Runtime& /*rt*/,
      bool /*enabled*/) {}
  void addListener(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*eventName*/) {}
  void removeListeners(facebook::jsi::Runtime& /*rt*/, double /*count*/) {}

 private:
  template <typename... Args>
  static void run(const std::function<void(Args...)>& action, Args... args) {
    if (action) {
      action(args...);
    }
  }

  const Actions actions_;
};

} // namespace rngtk
