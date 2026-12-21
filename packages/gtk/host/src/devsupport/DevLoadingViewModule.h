#pragma once

#include "devsupport/DevUI.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <functional>
#include <memory>
#include <optional>
#include <string>

namespace rngtk {

// React Native's DevLoadingView module, as Android's DevLoadingModule and
// iOS's RCTDevLoadingView: it shows a message in the dev UI, in GTK's
// on-screen display style rather than the colors JavaScript gives. A message
// with a dismiss button, as when Fast Refresh disconnects, stays until it is
// closed, and has a Reload button, which calls `reload`, as a reload
// reconnects. JavaScript calls it on its thread.
class DevLoadingViewModule
    : public facebook::react::NativeDevLoadingViewCxxSpec<
          DevLoadingViewModule> {
 public:
  DevLoadingViewModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::weak_ptr<DevUI> devUI,
      std::function<void()> reload)
      : NativeDevLoadingViewCxxSpec(std::move(jsInvoker)),
        devUI_(std::move(devUI)),
        reload_(std::move(reload)) {}

  void showMessage(
      facebook::jsi::Runtime& /*rt*/,
      const std::string& message,
      std::optional<int32_t> /*textColor*/,
      std::optional<int32_t> /*backgroundColor*/,
      std::optional<bool> dismissButton) {
    if (auto devUI = devUI_.lock()) {
      devUI->showLoadingView(
          message, dismissButton.value_or(false) ? reload_ : nullptr);
    }
  }

  void hide(facebook::jsi::Runtime& /*rt*/) {
    if (auto devUI = devUI_.lock()) {
      devUI->hideLoadingView();
    }
  }

 private:
  std::weak_ptr<DevUI> devUI_;
  std::function<void()> reload_;
};

} // namespace rngtk
