#pragma once

#include "app/DesktopSettings.h"
#include "app/WindowState.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <mutex>
#include <optional>

namespace facebook::react {

using DisplayMetrics =
    NativeDeviceInfoDisplayMetrics<double, double, double, double>;

template <>
struct Bridging<DisplayMetrics>
    : NativeDeviceInfoDisplayMetricsBridging<DisplayMetrics> {};

// Android's, in physical pixels, which the host does not report.
using DisplayMetricsAndroid = NativeDeviceInfoDisplayMetricsAndroid<
    double,
    double,
    double,
    double,
    double>;

template <>
struct Bridging<DisplayMetricsAndroid>
    : NativeDeviceInfoDisplayMetricsAndroidBridging<DisplayMetricsAndroid> {};

using DimensionsPayload = NativeDeviceInfoDimensionsPayload<
    std::optional<DisplayMetrics>,
    std::optional<DisplayMetrics>,
    std::optional<DisplayMetricsAndroid>,
    std::optional<DisplayMetricsAndroid>>;

template <>
struct Bridging<DimensionsPayload>
    : NativeDeviceInfoDimensionsPayloadBridging<DimensionsPayload> {};

using DeviceInfoConstants = NativeDeviceInfoDeviceInfoConstants<
    DimensionsPayload,
    std::optional<bool>,
    std::optional<bool>>;

template <>
struct Bridging<DeviceInfoConstants>
    : NativeDeviceInfoDeviceInfoConstantsBridging<DeviceInfoConstants> {};

} // namespace facebook::react

namespace rngtk {

// React Native's DeviceInfo module, which reports the main window's and the
// screen's sizes and scale, and the desktop's font scale, for Dimensions and
// PixelRatio, and sends didUpdateDimensions when they change, as iOS and
// Android do.
class DeviceInfoModule
    : public facebook::react::NativeDeviceInfoCxxSpec<DeviceInfoModule>,
      public WindowState::Observer,
      public DesktopSettings::Observer {
 public:
  DeviceInfoModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState,
      std::shared_ptr<const DesktopSettings> desktopSettings)
      : NativeDeviceInfoCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)),
        desktopSettings_(std::move(desktopSettings)) {}

  facebook::react::DeviceInfoConstants getConstants(facebook::jsi::Runtime& rt);

  void windowStateChanged(const WindowState& state) override;
  void desktopSettingsChanged(const DesktopSettings& settings) override;

  // What Dimensions reports.
  struct Metrics {
    WindowState::Metrics window;
    float fontScale{1};

    bool operator==(const Metrics& other) const = default;
  };

 private:
  Metrics metrics() const;
  void update();

  std::shared_ptr<const WindowState> windowState_;
  std::shared_ptr<const DesktopSettings> desktopSettings_;
  // What JavaScript has: read on its thread, changed on the main thread.
  std::mutex mutex_;
  Metrics lastMetrics_;
};

} // namespace rngtk
