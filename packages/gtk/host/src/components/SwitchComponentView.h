#pragma once

#include <rngtk/ComponentView.h>

#include <folly/dynamic.h>
#include <react/renderer/components/FBReactNativeSpec/EventEmitters.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>
#include <react/renderer/components/switch/GtkSwitchShadowNode.h>

#include <memory>
#include <optional>
#include <string>

namespace rngtk {

using namespace facebook::react;

// Drives the GtkSwitch of a Switch view, as iOS's RCTSwitchComponentView
// drives a UISwitch: applies value, disabled and colors, reports the user's
// toggles with onChange, and runs setValue. Gives the shadow node the
// GtkSwitch's size where it is. Main thread only.
class SwitchComponentView : public ComponentView {
 public:
  // The natural size of a GtkSwitch out of any window, which Switches take
  // until their views measure their own. Call on the main thread.
  static Size naturalSize();

  explicit SwitchComponentView(RngtkView* view);
  ~SwitchComponentView() override;

  void runCommand(const std::string& commandName, const folly::dynamic& args)
      override;

  // The GtkSwitch, which describes its role and state.
  GtkAccessible* accessibilityElement() const override;

  // From the GtkSwitch.
  void onToggled();

 protected:
  void updateProps(const Props::Shared& props, const Props::Shared& oldProps)
      override;
  void updateState(const State::Shared& state, const State::Shared& oldState)
      override;

 private:
  // Without reporting it.
  void setValue(bool value);
  // Gives the shadow node the size GTK measured, if it has another.
  void updateSize();

  GtkWidget* switch_;
  bool settingValue_{false};
  std::shared_ptr<const GtkSwitchShadowNode::ConcreteState> state_;
  // What GTK measured the GtkSwitch at last, or none yet.
  std::optional<Size> size_;
};

} // namespace rngtk
