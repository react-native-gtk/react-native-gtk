#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <functional>

namespace rngtk {

// React Native's DevMenu module, in every build, as Android and iOS have it:
// in development builds, it opens the dev menu, reloads the app and, while
// the app runs from Metro, turns Fast Refresh on and off; in release builds,
// it does nothing. Profiling has nothing to set on GTK. JavaScript calls it
// on its thread.
class DevMenuModule
    : public facebook::react::NativeDevMenuCxxSpec<DevMenuModule> {
 public:
  // What the module does, each if set. Any thread calls them.
  struct Actions {
    std::function<void()> show;
    std::function<void()> reload;
    std::function<void(bool enabled)> setHotLoadingEnabled;
  };

  explicit DevMenuModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      Actions actions = {})
      : NativeDevMenuCxxSpec(std::move(jsInvoker)),
        actions_(std::move(actions)) {}

  void show(facebook::jsi::Runtime& /*rt*/) {
    run(actions_.show);
  }
  void reload(facebook::jsi::Runtime& /*rt*/) {
    run(actions_.reload);
  }
  void setHotLoadingEnabled(facebook::jsi::Runtime& /*rt*/, bool enabled) {
    run(actions_.setHotLoadingEnabled, enabled);
  }
  void setProfilingEnabled(facebook::jsi::Runtime& /*rt*/, bool /*enabled*/) {}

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
