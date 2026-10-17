#pragma once

// For the PlatformConstantsAndroid type and its bridging.
#include <react/coremodules/PlatformConstantsModule.h>

namespace rngtk {

using namespace facebook::react;

// Replaces ReactCxxPlatform's PlatformConstants module, which reports React
// Native 1000.0.0 on Android 13. JavaScript reads it through
// Platform.gtk.js, with the Android spec ReactCxxPlatform implements.
class PlatformConstantsModule
    : public NativePlatformConstantsAndroidCxxSpec<PlatformConstantsModule> {
 public:
  explicit PlatformConstantsModule(std::shared_ptr<CallInvoker> jsInvoker)
      : NativePlatformConstantsAndroidCxxSpec(std::move(jsInvoker)) {}

  std::string getAndroidID(facebook::jsi::Runtime& /*rt*/) {
    return "";
  }

  // `Version` is the GTK version as major * 10000 + minor * 100 + micro, and
  // `Release` the same version as a string.
  PlatformConstantsAndroid getConstants(facebook::jsi::Runtime& rt);
};

} // namespace rngtk
