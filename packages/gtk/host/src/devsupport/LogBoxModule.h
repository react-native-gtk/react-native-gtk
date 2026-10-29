#pragma once

#include "devsupport/LogBoxSurface.h"
#include "runtime/MainThread.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>

namespace rngtk {

// React Native's LogBox module, as Android's LogBoxModule: it shows and hides
// LogBox's surface, on the main thread. JavaScript calls it on its thread.
class LogBoxModule : public facebook::react::NativeLogBoxCxxSpec<LogBoxModule> {
 public:
  LogBoxModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::weak_ptr<LogBoxSurface> surface)
      : NativeLogBoxCxxSpec(std::move(jsInvoker)),
        surface_(std::move(surface)) {}

  // In the order JavaScript calls them, as the main thread runs tasks in
  // order.
  void show(facebook::jsi::Runtime& /*rt*/) {
    runOnMainThread([surface = surface_] {
      if (auto strongSurface = surface.lock()) {
        strongSurface->show();
      }
    });
  }

  void hide(facebook::jsi::Runtime& /*rt*/) {
    runOnMainThread([surface = surface_] {
      if (auto strongSurface = surface.lock()) {
        strongSurface->hide();
      }
    });
  }

 private:
  std::weak_ptr<LogBoxSurface> surface_;
};

} // namespace rngtk
