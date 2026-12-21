#pragma once

#include <folly/dynamic.h>
#include <gtk/gtk.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk::widgets {

// GTK's toggle button: `src/ToggleButtonNativeComponent.ts`'s spec, which
// React Native's specs have no counterpart for.
inline constexpr char ToggleButtonComponentName[] = "GtkToggleButton";

using ToggleButtonShadowNode = SizedByGtkLeafShadowNode<
    ToggleButtonComponentName,
    facebook::react::GtkToggleButtonProps,
    facebook::react::GtkToggleButtonEventEmitter>;
using ToggleButtonComponentDescriptor =
    SizedByGtkComponentDescriptor<ToggleButtonShadowNode>;

// Drives a GtkToggleButton: its title, icon and style from the props, as
// ButtonComponentView's, and, as SwitchComponentView drives a GtkSwitch, it
// applies active when it changes, reports a person's toggles, a click, or
// Enter or Space, with onActiveChange, and runs setActive. GTK sizes the view,
// as the button's size where it is. Main thread only.
class ToggleButtonComponentView : public ComponentView {
 public:
  explicit ToggleButtonComponentView(RngtkView* view);
  ~ToggleButtonComponentView() override;

  // The GtkToggleButton, which describes its role, its name, and whether it's
  // pressed.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(button_);
  }

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  static void onToggled(GtkToggleButton* button, gpointer self);
  // Without reporting it.
  void setActive(bool active);

  GtkWidget* button_;
  // The theme's style classes it has for its appearance and its shape, if
  // any.
  const char* appearanceClass_{nullptr};
  const char* shapeClass_{nullptr};
  bool settingActive_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
