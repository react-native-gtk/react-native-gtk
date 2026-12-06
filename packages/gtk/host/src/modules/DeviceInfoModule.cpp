#include "modules/DeviceInfoModule.h"

namespace rngtk {

using namespace facebook::react;

namespace {

DimensionsPayload dimensions(const DeviceInfoModule::Metrics& metrics) {
  const auto displayMetrics = [&metrics](const Size& size) {
    return DisplayMetrics{
        .width = size.width,
        .height = size.height,
        .scale = metrics.window.scale,
        .fontScale = metrics.fontScale};
  };
  return DimensionsPayload{
      .window = displayMetrics(metrics.window.window),
      .screen = displayMetrics(metrics.window.screen),
      .windowPhysicalPixels = std::nullopt,
      .screenPhysicalPixels = std::nullopt};
}

} // namespace

DeviceInfoModule::Metrics DeviceInfoModule::metrics() const {
  const auto active = windows_->active();
  return {
      .window = active ? active->state.metrics : WindowState::Metrics{},
      .fontScale = desktopSettings_->fontScale()};
}

DeviceInfoConstants DeviceInfoModule::getConstants(
    facebook::jsi::Runtime& /*rt*/) {
  const auto metrics = this->metrics();
  {
    std::scoped_lock lock(mutex_);
    lastMetrics_ = metrics;
  }
  return DeviceInfoConstants{
      .Dimensions = dimensions(metrics),
      .isEdgeToEdge = std::nullopt,
      .isIPhoneX_deprecated = std::nullopt};
}

void DeviceInfoModule::windowsChanged(const Windows& /*windows*/) {
  update();
}

void DeviceInfoModule::desktopSettingsChanged(
    const DesktopSettings& /*settings*/) {
  update();
}

void DeviceInfoModule::update() {
  const auto metrics = this->metrics();
  {
    std::scoped_lock lock(mutex_);
    if (metrics == lastMetrics_) {
      return;
    }
    lastMetrics_ = metrics;
  }
  emitDeviceEvent(
      "didUpdateDimensions",
      [payload = dimensions(metrics), jsInvoker = jsInvoker_](
          facebook::jsi::Runtime& rt, std::vector<facebook::jsi::Value>& args) {
        args.emplace_back(bridging::toJs(rt, payload, jsInvoker));
      });
}

} // namespace rngtk
