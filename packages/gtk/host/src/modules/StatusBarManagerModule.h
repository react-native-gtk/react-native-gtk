#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <optional>
#include <string>

namespace rngtk {

// A desktop has no status bar for an app to style or hide, so this does
// nothing. React Native's StatusBar requires the module as it loads, and apps
// on every platform render a StatusBar.
class StatusBarManagerModule
    : public facebook::react::NativeStatusBarManagerIOSCxxSpec<
          StatusBarManagerModule> {
 public:
  explicit StatusBarManagerModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeStatusBarManagerIOSCxxSpec(std::move(jsInvoker)) {}

  facebook::jsi::Object getConstants(facebook::jsi::Runtime& rt) {
    facebook::jsi::Object constants(rt);
    constants.setProperty(rt, "HEIGHT", 0);
    return constants;
  }
  void getHeight(facebook::jsi::Runtime& rt, facebook::jsi::Function callback) {
    facebook::jsi::Object result(rt);
    result.setProperty(rt, "height", 0);
    callback.call(rt, result);
  }
  void addListener(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& /*eventType*/) {}
  void removeListeners(facebook::jsi::Runtime& /*rt*/, double /*count*/) {}
  void setStyle(
      facebook::jsi::Runtime& /*rt*/,
      const std::optional<std::string>& /*statusBarStyle*/,
      bool /*animated*/) {}
  void setHidden(
      facebook::jsi::Runtime& /*rt*/,
      bool /*hidden*/,
      const std::string& /*withAnimation*/) {}
  std::optional<std::string> getVerticalBarEdge(
      facebook::jsi::Runtime& /*rt*/) {
    return std::nullopt;
  }
};

} // namespace rngtk
