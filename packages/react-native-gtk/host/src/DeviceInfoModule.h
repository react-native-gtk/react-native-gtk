#pragma once

#include "WindowState.h"

// For the DeviceInfo types and their bridging.
#include <react/coremodules/DeviceInfoModule.h>

#include <memory>
#include <mutex>

namespace rngtk {

using namespace facebook::react;

// Replaces ReactCxxPlatform's DeviceInfo module, which reports a 1280 by 720
// window that never changes. Reports the window's and the screen's sizes,
// scale and font scale, for Dimensions and PixelRatio, and sends
// didUpdateDimensions when they change, as iOS and Android do.
class DeviceInfoModule : public NativeDeviceInfoCxxSpec<DeviceInfoModule>,
                         public WindowState::Observer {
 public:
  DeviceInfoModule(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState)
      : NativeDeviceInfoCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)) {}

  DeviceInfoConstants getConstants(facebook::jsi::Runtime& rt);

  void windowStateChanged(const WindowState& state) override;

 private:
  std::shared_ptr<const WindowState> windowState_;
  // What JavaScript has: read on its thread, changed on the main thread.
  std::mutex mutex_;
  WindowState::Metrics lastMetrics_;
};

} // namespace rngtk
