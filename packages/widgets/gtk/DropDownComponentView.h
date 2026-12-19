#pragma once

#include <folly/dynamic.h>
#include <gtk/gtk.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>
#include <vector>

namespace rngtk::widgets {

// GTK's own component: `packages/gtk/components/drop-down`'s spec.
inline constexpr char DropDownComponentName[] = "GtkDropDown";

using DropDownShadowNode = SizedByGtkLeafShadowNode<
    DropDownComponentName,
    facebook::react::GtkDropDownProps,
    facebook::react::GtkDropDownEventEmitter>;
using DropDownComponentDescriptor =
    SizedByGtkComponentDescriptor<DropDownShadowNode>;

// Drives a GtkDropDown of its items' labels, as ComboRowComponentView drives
// an AdwComboRow. It chooses the first item with the props' value, or its
// first item, since GTK always shows one. It reports a person's choice from
// its popover with onValueChange, by the item's value, and setValue chooses
// the props' item again. GTK sizes the view, as the drop-down's size where it
// is. Main thread only.
class DropDownComponentView : public ComponentView {
 public:
  explicit DropDownComponentView(RngtkView* view);
  ~DropDownComponentView() override;

  // The GtkDropDown, which describes its role and the chosen item, and takes
  // the keyboard focus.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(dropDown_);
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
  static void
  onSelectedNotify(GObject* dropDown, GParamSpec* property, gpointer self);
  void updateItems(const facebook::react::GtkDropDownProps& props);
  // Chooses the first item with value_, or the first item, without
  // reporting it.
  void showValue();

  GtkDropDown* dropDown_;
  // The items' values, in order, as the drop-down's model has their labels.
  std::vector<std::string> values_;
  // The value the props, or setValue, say.
  std::string value_;
  // While it applies its props or chooses an item, which a person does not.
  bool changing_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
