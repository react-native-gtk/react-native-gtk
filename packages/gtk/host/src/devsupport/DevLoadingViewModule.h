#pragma once

#include "devsupport/DevUI.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <optional>
#include <string>

namespace rngtk {

// React Native's DevLoadingView module, as Android's DevLoadingModule and
// iOS's RCTDevLoadingView: it shows a message in the dev UI's banner, such as
// Fast Refresh's. JavaScript calls it on its thread.
class DevLoadingViewModule
    : public facebook::react::NativeDevLoadingViewCxxSpec<
          DevLoadingViewModule> {
 public:
  DevLoadingViewModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::weak_ptr<DevUI> devUI)
      : NativeDevLoadingViewCxxSpec(std::move(jsInvoker)),
        devUI_(std::move(devUI)) {}

  void showMessage(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& message,
      std::optional<int32_t> textColor,
      std::optional<int32_t> backgroundColor,
      std::optional<bool> /*dismissButton*/) {
    if (auto devUI = devUI_.lock()) {
      devUI->showLoadingView(
          message,
          textColor ? facebook::react::SharedColor(*textColor)
                    : facebook::react::SharedColor(),
          backgroundColor ? facebook::react::SharedColor(*backgroundColor)
                          : facebook::react::SharedColor());
    }
  }

  void hide(facebook::jsi::Runtime& /*rt*/) {
    if (auto devUI = devUI_.lock()) {
      devUI->hideLoadingView();
    }
  }

 private:
  std::weak_ptr<DevUI> devUI_;
};

} // namespace rngtk
