#pragma once

#include "ViewWidget.h"

#include <folly/dynamic.h>
#include <react/renderer/components/FBReactNativeSpec/EventEmitters.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>
#include <react/renderer/mounting/ShadowView.h>

#include <memory>
#include <optional>
#include <string>

namespace rngtk {

using namespace facebook::react;

// Drives the GtkSwitch of a Switch view, as iOS's RCTSwitchComponentView
// drives a UISwitch: applies value, disabled and colors, reports the user's
// toggles with onChange, and runs setValue. Main thread only.
class SwitchController {
 public:
  explicit SwitchController(RngtkView* view);
  ~SwitchController();

  SwitchController(const SwitchController&) = delete;
  SwitchController& operator=(const SwitchController&) = delete;

  void update(const ShadowView& shadowView);
  void runCommand(const std::string& commandName, const folly::dynamic& args);

  // From the GtkSwitch.
  void onToggled();

 private:
  // Without reporting it.
  void setValue(bool value);

  RngtkView* view_;
  GtkWidget* switch_;
  Tag tag_{};
  std::shared_ptr<const SwitchEventEmitter> eventEmitter_;
  // As iOS, value applies only when it changes.
  std::optional<bool> value_;
  bool settingValue_{false};
};

} // namespace rngtk
