#pragma once

#include "ComboRowShadowNode.h"
#include "RowSides.h"

#include <adwaita.h>
#include <folly/dynamic.h>
#include <rngtk/ComponentView.h>

#include <string>
#include <vector>

namespace rngtk::adwaita {

// Shows a ComboRow as an AdwComboRow, which its list holds in its view's
// place (SizedByGtk::setContainerChild): its title and subtitle, read as plain
// text, its items' labels, the chosen item's at its end or as its subtitle,
// and its children, the slots beside its title (RowSides). As
// ToggleGroupComponentView names its toggles, it chooses the first item with
// the props' value, or its first item, as libadwaita always shows one. It
// reports a person's choice from its popover with onValueChange, by the
// item's value, and setValue chooses the props' item again.
class ComboRowComponentView : public ComponentView {
 public:
  explicit ComboRowComponentView(RngtkView* view);
  ~ComboRowComponentView() override;

  // The row, which describes its role, its name from its title, and the
  // chosen item.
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
  static void
  onSelectedNotify(GObject* row, GParamSpec* property, gpointer self);
  void updateItems(const facebook::react::AdwComboRowProps& props);
  // Chooses the first item with value_, or the first item, without
  // reporting it.
  void showValue();

  // A reference.
  AdwComboRow* row_;
  RowSides sides_{ADW_ACTION_ROW(row_)};
  // The items' values, in order, as the row's model has their labels.
  std::vector<std::string> values_;
  // The value the props, or setValue, say.
  std::string value_;
  // While it applies its props or chooses an item, which a person does not.
  bool changing_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
