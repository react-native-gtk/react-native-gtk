#pragma once

#include "HeaderBarShadowNode.h"

#include <rngtk/ComponentView.h>

#include <memory>
#include <vector>

namespace rngtk {

// Shows a HeaderBar as an AdwHeaderBar: its title, the window's own unless
// it has one, the window's buttons, and its children, a HeaderBarStart and a
// HeaderBarEnd, packed at its start and end. Gives its shadow node the
// header bar's height, which the props, the children's sizes and the
// desktop's text scaling change.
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
  // Measures the header bar, which restyles it first, and gives the shadow
  // node its height, if it has another.
  void updateHeight();
  void unpack(RngtkView* child);

  static void
  onTextScaleChanged(GObject* settings, GParamSpec* property, gpointer self);

  GtkWidget* headerBar_;
  // Shows the title, once the props give one.
  GtkWidget* windowTitle_{nullptr};
  // The children it packed.
  std::vector<RngtkView*> children_;
  std::shared_ptr<const HeaderBarShadowNode::ConcreteState> state_;
};

} // namespace rngtk
