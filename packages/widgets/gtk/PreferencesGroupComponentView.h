#pragma once

#include "PreferencesGroupShadowNode.h"

#include <adwaita.h>
#include <rngtk/ComponentView.h>
#include <rngtk/HeldViews.h>

#include <vector>

namespace rngtk::widgets {

// Shows a PreferencesGroup as an AdwPreferencesGroup: its title and
// description, read as plain text, its rows, which its list holds
// (containerChildOf), in their order, and its slots, "header-suffix", at the
// end of its header, and "footer", below its rows. Its view shows it, unless
// a preferences page holds it, in its view's place (holdInContainer). Main
// thread only.
class PreferencesGroupComponentView : public ComponentView {
 public:
  explicit PreferencesGroupComponentView(RngtkView* view);
  ~PreferencesGroupComponentView() override;

  // The group, which describes its role, and its name from its title.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(group_);
  }

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

  // Has the container that mounts it, a preferences page, hold the group in
  // its view's place (containerChildOf) rather than its view. For the rest of
  // its life, as its React parent stays.
  void holdInContainer();

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  // Adds the rows in their order among the children.
  void packRows();

  // A reference.
  AdwPreferencesGroup* group_;
  // The children, in order.
  std::vector<RngtkView*> children_;
  HeldViews rows_;
  HeldView headerSuffix_;
  HeldView footer_;
  // What footer_ added, which it removes.
  GtkWidget* footerWidget_{nullptr};
  bool isHeldByContainer_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
