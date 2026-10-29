#include "modules/PlatformConstantsModule.h"

#include <cxxreact/ReactNativeVersion.h>
#include <gtk/gtk.h>

namespace rngtk {

using namespace facebook::react;

PlatformConstantsAndroid PlatformConstantsModule::getConstants(
    facebook::jsi::Runtime& /*rt*/) {
  const auto major = static_cast<int>(gtk_get_major_version());
  const auto minor = static_cast<int>(gtk_get_minor_version());
  const auto micro = static_cast<int>(gtk_get_micro_version());
  return PlatformConstantsAndroid{
      .isTesting = false,
      .isDisableAnimations = false,
      .reactNativeVersion =
          {
              .major = ReactNativeVersion.Major,
              .minor = ReactNativeVersion.Minor,
              .patch = ReactNativeVersion.Patch,
              .prerelease = std::nullopt,
          },
      .Version = major * 10000 + minor * 100 + micro,
      .Release = std::to_string(major) + "." + std::to_string(minor) + "." +
          std::to_string(micro),
      .Fingerprint = "",
      .Model = "",
      .ServerHost = "",
      .uiMode = "",
      .Brand = "",
      .Manufacturer = "",
  };
}

} // namespace rngtk
