#include <react/renderer/graphics/PlatformColorParser.h>

namespace facebook::react {

ThemeColorRegistry& ThemeColorRegistry::shared() {
  static ThemeColorRegistry registry;
  return registry;
}

Color ThemeColorRegistry::colorFor(ThemeColorRequest request) {
  std::string key;
  for (const auto& name : request.names) {
    key += name + '\n';
  }
  key += '\n' + request.fallback;
  const std::lock_guard<std::mutex> lock(mutex_);
  auto found = indexes_.find(key);
  if (found == indexes_.end()) {
    if (requests_.size() >= HostPlatformColor::kMaxThemeColors) {
      return HostPlatformColor::UndefinedColor;
    }
    found = indexes_.emplace(key, requests_.size()).first;
    requests_.push_back(std::move(request));
  }
  const size_t index = found->second;
  return HostPlatformColor::kThemeColorMarker | static_cast<int32_t>(index);
}

std::vector<ThemeColorRequest> ThemeColorRegistry::requests() {
  const std::lock_guard<std::mutex> lock(mutex_);
  return requests_;
}

std::vector<ThemeColorRequest> ThemeColorRegistry::requestsFrom(size_t first) {
  const std::lock_guard<std::mutex> lock(mutex_);
  if (first >= requests_.size()) {
    return {};
  }
  return {
      requests_.begin() + static_cast<std::ptrdiff_t>(first), requests_.end()};
}

SharedColor parsePlatformColor(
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

} // namespace facebook::react
