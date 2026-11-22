#pragma once

#include "ActionRowShadowNode.h"

#include <adwaita.h>
#include "RowSides.h"

#include <rngtk/ComponentView.h>

namespace rngtk::adwaita {

// Shows an ActionRow as an AdwActionRow, which its list holds in its view's
// place (SizedByGtk::setContainerChild): its title and subtitle, read as plain
// text, in libadwaita's property style if its appearance says so, and its
// children, the slots beside its title (RowSides). It sends onActivate when a
// person activates it, while it is activatable.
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

  // A reference.
  AdwActionRow* const row_;
  RowSides sides_{row_};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
