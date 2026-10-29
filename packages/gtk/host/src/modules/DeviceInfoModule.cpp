#include "modules/DeviceInfoModule.h"

namespace rngtk {

using namespace facebook::react;

namespace {

DimensionsPayload dimensions(const WindowState::Metrics& metrics) {
  const auto displayMetrics = [&metrics](const Size& size) {
    return DisplayMetrics{
        .width = size.width,
        .height = size.height,
        .scale = metrics.scale,
        .fontScale = metrics.fontScale};
  };
  return DimensionsPayload{
      .window = displayMetrics(metrics.window),
      .screen = displayMetrics(metrics.screen),
      .windowPhysicalPixels = std::nullopt,
      .screenPhysicalPixels = std::nullopt};
}

} // namespace

DeviceInfoConstants DeviceInfoModule::getConstants(
    facebook::jsi::Runtime& /*rt*/) {
  const auto metrics = windowState_->metrics();
  {
    std::scoped_lock lock(mutex_);
    lastMetrics_ = metrics;
  }
  return DeviceInfoConstants{
      .Dimensions = dimensions(metrics),
      .isEdgeToEdge = std::nullopt,
      .isIPhoneX_deprecated = std::nullopt};
}

void DeviceInfoModule::windowStateChanged(const WindowState& state) {
  const auto metrics = state.metrics();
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
