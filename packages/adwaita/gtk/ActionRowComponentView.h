#pragma once

#include "ActionRowShadowNode.h"

#include <adwaita.h>
#include <rngtk/ComponentView.h>
#include <rngtk/HeldViews.h>
#include <rngtk/Slot.h>

#include <vector>

namespace rngtk::adwaita {

// Shows an ActionRow as an AdwActionRow, which its list holds in its view's
// place (SizedByGtk::setContainerChild): its title and subtitle, read as plain
// text, in libadwaita's property style if its appearance says so, and its
// children, slots: "prefix", before the title, and "suffix", after it, added in
// their order as libadwaita adds and spaces its own, each as large as what it
// holds, centered down. It sends onActivate when a person activates it, while
// it is activatable.
class ActionRowComponentView : public ComponentView {
 public:
  explicit ActionRowComponentView(RngtkView* view);
  ~ActionRowComponentView() override;

  // The row, which describes its role, and its name from its title.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(row_);
  }

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  static void onActivated(AdwActionRow* row, gpointer self);
  // Adds the prefixes and the suffixes in their order among the children.
  void pack();

  // A reference.
  AdwActionRow* const row_;
  // The children, in order.
  std::vector<RngtkView*> children_;
  HeldViews prefixes_;
  HeldViews suffixes_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
