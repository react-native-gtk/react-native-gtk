#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <optional>
#include <string>

namespace facebook::react {

using ReactNativeVersionAndroid =
    NativePlatformConstantsAndroidReactNativeVersionAndroid<
        int,
        int,
        int,
        std::optional<int>>;

template <>
struct Bridging<ReactNativeVersionAndroid>
    : NativePlatformConstantsAndroidReactNativeVersionAndroidBridging<
          ReactNativeVersionAndroid> {};

using PlatformConstantsAndroid =
    NativePlatformConstantsAndroidPlatformConstantsAndroid<
        bool,
        std::optional<bool>,
        ReactNativeVersionAndroid,
        int,
        std::string,
        std::string,
        std::string,
        std::string,
        std::optional<std::string>,
        std::string,
        std::string,
        std::string>;

template <>
struct Bridging<PlatformConstantsAndroid>
    : NativePlatformConstantsAndroidPlatformConstantsAndroidBridging<
          PlatformConstantsAndroid> {};

} // namespace facebook::react

namespace rngtk {

using namespace facebook::react;

// React Native's PlatformConstants module, which JavaScript reads through
// Platform.gtk.js, with the Android spec Platform.android.js reads.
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
