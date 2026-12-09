#pragma once

// In place of ReactCommon's platform/cxx, which has no platform colors:
// PlatformColor's names and fallback, as Android's JavaScript gives them,
// become a theme color (HostPlatformColor.h).

#include <react/renderer/core/RawValue.h>
#include <react/renderer/graphics/Color.h>
#include <react/renderer/graphics/fromRawValueShared.h>
#include <react/utils/ContextContainer.h>

#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>

namespace facebook::react {

// What a theme color was asked for as.
struct ThemeColorRequest {
  std::vector<std::string> names;
  std::string fallback;
};

// The theme colors, by their index. Parsing props adds to them, on any thread;
// the main thread gives them values before those props reach a widget.
class ThemeColorRegistry {
 public:
  static ThemeColorRegistry& shared();

  Color colorFor(ThemeColorRequest request);

  std::vector<ThemeColorRequest> requests();

  // Those from index `first` on.
  std::vector<ThemeColorRequest> requestsFrom(size_t first);

 private:
  std::mutex mutex_;
  std::vector<ThemeColorRequest> requests_;
  std::unordered_map<std::string, size_t> indexes_;
};

SharedColor parsePlatformColor(
    const ContextContainer& contextContainer,
    int32_t surfaceId,
    const RawValue& value);

inline void fromRawValue(
    const ContextContainer& contextContainer,
    int32_t surfaceId,
    const RawValue& value,
    SharedColor& result) {
  fromRawValueShared(
      contextContainer, surfaceId, value, result, parsePlatformColor);
}

} // namespace facebook::react
