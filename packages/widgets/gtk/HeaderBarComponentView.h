#pragma once

#include "HeaderBarShadowNode.h"

#include <rngtk/ComponentView.h>
#include <rngtk/HeldViews.h>
#include <rngtk/TitleBar.h>

#include <vector>

namespace rngtk::widgets {

// Shows a HeaderBar as an AdwHeaderBar: its title, the window's own unless
// it has one, the window's buttons, and its children, slots: "start" and
// "end", packed at its start and end in their order, as libadwaita packs and
// spaces its own children, and "title", its title widget, in place of the
// title, each as large as what it holds, centered down. GTK sizes it as its
// AdwHeaderBar asks, which the props, where it is, the slots' sizes and the
// desktop's text scaling change. The window's title bar hides while it shows,
// unless it's in a dialog, so the window never shows two.
class HeaderBarComponentView : public ComponentView {
 public:
  explicit HeaderBarComponentView(RngtkView* view);
  ~HeaderBarComponentView() override;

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
  // Packs the start's and the end's slots in their order among the
  // children.
  void pack();
  void remove(GtkWidget* slot);
  // Shows the title widget, the title the props give, or the window's.
  void updateTitleWidget();

  GtkWidget* headerBar_;
  // A reference to what shows the title the props give.
  GtkWidget* windowTitle_;
  bool hasTitle_{false};
  // The children, in order.
  std::vector<RngtkView*> children_;
  HeldViews start_;
  HeldViews end_;
  HeldView title_;
  SizedByGtk sizedByGtk_{view_};
  TitleBarRequest titleBar_{GTK_WIDGET(view_), /*hidden=*/true};
};

} // namespace rngtk::widgets
