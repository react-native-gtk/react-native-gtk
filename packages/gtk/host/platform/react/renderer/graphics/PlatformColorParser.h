#pragma once

// In place of ReactCommon's platform/cxx, which has no platform colors:
// PlatformColor's names and fallback, as Android's JavaScript gives them,
// become a theme color (HostPlatformColor.h).

#include <react/debug/react_native_expect.h>
#include <react/renderer/core/RawValue.h>
#include <react/renderer/graphics/Color.h>
#include <react/renderer/graphics/fromRawValueShared.h>
#include <react/utils/ContextContainer.h>

#include <functional>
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

// The theme colors, by their index. Parsing props adds to them, on any thread.
class ThemeColorRegistry {
 public:
  static ThemeColorRegistry& shared() {
    static ThemeColorRegistry registry;
    return registry;
  }

  // Told of each new theme color's index, which the main thread gives a value.
  void setOnAdded(std::function<void(size_t)> onAdded) {
    const std::lock_guard<std::mutex> lock(mutex_);
    onAdded_ = std::move(onAdded);
  }

  Color colorFor(ThemeColorRequest request) {
    std::string key;
    for (const auto& name : request.names) {
      key += name + '\n';
    }
    key += '\n' + request.fallback;
    std::function<void(size_t)> onAdded;
    size_t index = 0;
    {
      const std::lock_guard<std::mutex> lock(mutex_);
      auto found = indexes_.find(key);
      if (found == indexes_.end()) {
        if (requests_.size() >= HostPlatformColor::kMaxThemeColors) {
          return HostPlatformColor::UndefinedColor;
        }
        found = indexes_.emplace(key, requests_.size()).first;
        requests_.push_back(std::move(request));
        onAdded = onAdded_;
      }
      index = found->second;
    }
    // Outside the lock, as on the main thread it reads the requests.
    if (onAdded) {
      onAdded(index);
    }
    return HostPlatformColor::kThemeColorMarker | static_cast<int32_t>(index);
  }

  std::vector<ThemeColorRequest> requests() {
    const std::lock_guard<std::mutex> lock(mutex_);
    return requests_;
  }

 private:
  std::mutex mutex_;
  std::vector<ThemeColorRequest> requests_;
  std::unordered_map<std::string, size_t> indexes_;
  std::function<void(size_t)> onAdded_;
};

inline SharedColor parsePlatformColor(
    const ContextContainer& /*contextContainer*/,
    int32_t /*surfaceId*/,
    const RawValue& value) {
  if (!value.hasType<std::unordered_map<std::string, RawValue>>()) {
    return {};
  }
  auto map = (std::unordered_map<std::string, RawValue>)value;
  ThemeColorRequest request;
  auto names = map.find("resource_paths");
  if (names != map.end() && names->second.hasType<std::vector<std::string>>()) {
    request.names = (std::vector<std::string>)names->second;
  }
  auto fallback = map.find("fallback");
  if (fallback != map.end() && fallback->second.hasType<std::string>()) {
    request.fallback = (std::string)fallback->second;
  }
  if (request.names.empty() && request.fallback.empty()) {
    return {};
  }
  return {ThemeColorRegistry::shared().colorFor(std::move(request))};
}

inline void fromRawValue(
    const ContextContainer& contextContainer,
    int32_t surfaceId,
    const RawValue& value,
    SharedColor& result) {
  fromRawValueShared(
      contextContainer, surfaceId, value, result, parsePlatformColor);
}

} // namespace facebook::react
