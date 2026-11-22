#pragma once

#include "RowSides.h"
#include "SwitchRowShadowNode.h"

#include <adwaita.h>
#include <folly/dynamic.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk::adwaita {

// Shows a SwitchRow as an AdwSwitchRow, which its list holds in its view's
// place (SizedByGtk::setContainerChild): its title and subtitle, read as plain
// text, its switch, on while its value is, and its children, the slots beside
// its title (RowSides). As SwitchComponentView drives a GtkSwitch, it applies
// value when it changes, reports a person's toggles, a click on the row or the
// switch, or Enter or Space, with onValueChange, and runs setValue.
class SwitchRowComponentView : public ComponentView {
 public:
  explicit SwitchRowComponentView(RngtkView* view);
  ~SwitchRowComponentView() override;

  // The row, which describes its role, its state, and its name from its
  // title.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(row_);
  }

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;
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
  static void onActiveNotify(GObject* row, GParamSpec* property, gpointer self);
  // Without reporting it.
  void setValue(bool value);

  // A reference.
  AdwSwitchRow* const row_;
  RowSides sides_{ADW_ACTION_ROW(row_)};
  bool settingValue_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
