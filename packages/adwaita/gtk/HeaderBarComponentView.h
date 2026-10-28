#pragma once

#include "HeaderBarShadowNode.h"

#include <rngtk/ComponentView.h>

#include <vector>

namespace rngtk {

// Shows a HeaderBar as an AdwHeaderBar: its title, the window's own unless
// it has one, the window's buttons, and its children, a HeaderBarStart and a
// HeaderBarEnd, packed at its start and end. GTK sizes it as its
// AdwHeaderBar asks, which the props, where it is, the children's sizes and
// the desktop's text scaling change.
class HeaderBarComponentView : public ComponentView {
 public:
  explicit HeaderBarComponentView(RngtkView* view);
  ~HeaderBarComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(const Props::Shared& props, const Props::Shared& oldProps)
      override;
  void updateState(const State::Shared& state, const State::Shared& oldState)
      override;

 private:
  void unpack(RngtkView* child);

  GtkWidget* headerBar_;
  // Shows the title, once the props give one.
  GtkWidget* windowTitle_{nullptr};
  // The children it packed.
  std::vector<RngtkView*> children_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
