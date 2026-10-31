#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>

namespace rngtk {

// A desktop has nothing to vibrate, so this does nothing, as React Native's
// Vibration does on a device without a motor. Its JavaScript requires the
// module as it loads.
class VibrationModule
    : public facebook::react::NativeVibrationCxxSpec<VibrationModule> {
 public:
  explicit VibrationModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeVibrationCxxSpec(std::move(jsInvoker)) {}

  facebook::jsi::Object getConstants(facebook::jsi::Runtime& rt) {
    return facebook::jsi::Object(rt);
  }
  void vibrate(facebook::jsi::Runtime& /*rt*/, double /*pattern*/) {}
  void vibrateByPattern(
      facebook::jsi::Runtime& /*rt*/,
      facebook::jsi::Array /*pattern*/,
      double /*repeat*/) {}
  void cancel(facebook::jsi::Runtime& /*rt*/) {}
};

} // namespace rngtk
