#pragma once

#include <rngtk/ComponentView.h>

#include <folly/dynamic.h>
#include <react/renderer/components/FBReactNativeSpec/EventEmitters.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk {

// Drives the GtkSwitch of a Switch view, as iOS's RCTSwitchComponentView
// drives a UISwitch: applies value, disabled and colors, reports the user's
// toggles with onChange, and runs setValue. GTK sizes the view, as the
// GtkSwitch's size where it is. Main thread only.
class SwitchComponentView : public ComponentView {
 public:
  // The natural size of a GtkSwitch out of any window, which Switches take
  // until GTK has measured their own. Call on the main thread.
  static facebook::react::Size naturalSize();

  explicit SwitchComponentView(RngtkView* view);
  ~SwitchComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

  // The GtkSwitch, which describes its role and state.
  GtkAccessible* accessibilityElement() const override;
  void themeColorsChanged() override {
    updateProps(props_, props_);
  }

  // From the GtkSwitch.
  void onToggled();

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  // Without reporting it.
  void setValue(bool value);

  GtkWidget* switch_;
  bool settingValue_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
