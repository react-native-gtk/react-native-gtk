#pragma once

#include <RNGtkSpec/RNGtkSpecJSI.h>

#include <memory>
#include <optional>
#include <string>

namespace facebook::react {

using ReactNativeVersionGtk = NativePlatformConstantsGtkReactNativeVersionGtk<
    int,
    int,
    int,
    std::optional<std::string>>;

template <>
struct Bridging<ReactNativeVersionGtk>
    : NativePlatformConstantsGtkReactNativeVersionGtkBridging<
          ReactNativeVersionGtk> {};

using PlatformConstantsGtk = NativePlatformConstantsGtkPlatformConstantsGtk<
    bool,
    ReactNativeVersionGtk,
    std::string,
    std::string,
    std::optional<std::string>,
    std::optional<std::string>,
    bool>;

template <>
struct Bridging<PlatformConstantsGtk>
    : NativePlatformConstantsGtkPlatformConstantsGtkBridging<
          PlatformConstantsGtk> {};

} // namespace facebook::react

namespace rngtk {

// React Native's PlatformConstants module, which JavaScript reads through
// Platform.gtk.js, with the gtk package's own spec
// (NativePlatformConstantsGtk): GTK's version, and the system's.
class PlatformConstantsModule
    : public facebook::react::NativePlatformConstantsGtkCxxSpec<
          PlatformConstantsModule> {
 public:
  explicit PlatformConstantsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativePlatformConstantsGtkCxxSpec(std::move(jsInvoker)) {}

  facebook::react::PlatformConstantsGtk getConstants(
      facebook::jsi::Runtime& rt);
};

} // namespace rngtk
