#pragma once

// In place of ReactCommon's platform/cxx: a color may be a theme color, which
// PlatformColor names, and which follows the theme. A Color stays the 32 bits
// it is there, with one range that stands for a theme color rather than for its
// value: alpha 1, red 0xFE, then its index. Reading a color's components gives
// its current value, wherever that happens, so that all that draws follows it.
// No color is the last value of that range, which no theme color takes, so
// that transparent black, 0, stays a color: a nested Text's transparent color
// overrides its parent's.

#include <react/renderer/graphics/ColorComponents.h>

#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>

namespace facebook::react {

using Color = int32_t;

namespace HostPlatformColor {
inline constexpr int32_t kThemeColorMarker = 0x01FE0000;
inline constexpr int32_t kThemeColorMarkerMask =
    static_cast<int32_t>(0xFFFF0000);
inline constexpr size_t kMaxThemeColors = 4096;

constexpr facebook::react::Color UndefinedColor = kThemeColorMarker | 0xFFFF;

// The theme colors' current values, which the main thread writes when the theme
// changes (ThemeColors.cpp), and any thread reads.
inline std::array<std::atomic<int32_t>, kMaxThemeColors> themeColorValues{};

inline constexpr bool isThemeColor(Color color) {
  return (color & kThemeColorMarkerMask) == kThemeColorMarker &&
      color != UndefinedColor;
}

// A color's value now.
inline Color resolve(Color color) {
  if (!isThemeColor(color)) {
    return color;
  }
  const auto index = static_cast<size_t>(color & 0xFFFF);
  return index < kMaxThemeColors
      ? themeColorValues[index].load(std::memory_order_relaxed)
      : color;
}
} // namespace HostPlatformColor

inline Color
hostPlatformColorFromRGBA(uint8_t r, uint8_t g, uint8_t b, uint8_t a) {
  // Clear of the theme colors' range: at this alpha, the change doesn't show.
  if (a == 1 && r == 0xFE) {
    r = 0xFF;
  }
  return (a & 0xff) << 24 | (r & 0xff) << 16 | (g & 0xff) << 8 | (b & 0xff);
}

inline Color hostPlatformColorFromComponents(ColorComponents components) {
  float ratio = 255;
  return hostPlatformColorFromRGBA(
      static_cast<uint8_t>(std::round(components.red * ratio)),
      static_cast<uint8_t>(std::round(components.green * ratio)),
      static_cast<uint8_t>(std::round(components.blue * ratio)),
      static_cast<uint8_t>(std::round(components.alpha * ratio)));
}

inline float alphaFromHostPlatformColor(Color color) {
  return static_cast<float>((HostPlatformColor::resolve(color) >> 24) & 0xff);
}

inline float redFromHostPlatformColor(Color color) {
  return static_cast<float>((HostPlatformColor::resolve(color) >> 16) & 0xff);
}

inline float greenFromHostPlatformColor(Color color) {
  return static_cast<float>((HostPlatformColor::resolve(color) >> 8) & 0xff);
}

inline float blueFromHostPlatformColor(Color color) {
  return static_cast<float>((HostPlatformColor::resolve(color) >> 0) & 0xff);
}

// A theme color may be drawn once the theme gives it a value.
inline bool hostPlatformColorIsColorMeaningful(Color color) noexcept {
  return HostPlatformColor::isThemeColor(color) ||
      alphaFromHostPlatformColor(color) > 0;
}

inline ColorComponents colorComponentsFromHostPlatformColor(Color color) {
  float ratio = 255;
  return ColorComponents{
      .red = static_cast<float>(redFromHostPlatformColor(color)) / ratio,
      .green = static_cast<float>(greenFromHostPlatformColor(color)) / ratio,
      .blue = static_cast<float>(blueFromHostPlatformColor(color)) / ratio,
      .alpha = static_cast<float>(alphaFromHostPlatformColor(color)) / ratio};
}

} // namespace facebook::react
