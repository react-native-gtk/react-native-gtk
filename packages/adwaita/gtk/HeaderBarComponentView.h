#pragma once

#include "HeaderBarShadowNode.h"

#include <rngtk/ComponentView.h>

#include <memory>

namespace rngtk {

// Shows a HeaderBar as an AdwHeaderBar: its title, the window's own unless
// it has one, and the window's buttons. Gives its shadow node the header
// bar's height, which the props and the desktop's text scaling change.
class HeaderBarComponentView : public ComponentView {
 public:
  explicit HeaderBarComponentView(RngtkView* view);
  ~HeaderBarComponentView() override;

 protected:
  void updateProps(const Props::Shared& props, const Props::Shared& oldProps)
      override;
  void updateState(const State::Shared& state, const State::Shared& oldState)
      override;

 private:
  // Measures the header bar, which restyles it first, and gives the shadow
  // node its height, if it has another.
  void updateHeight();

  static void
  onTextScaleChanged(GObject* settings, GParamSpec* property, gpointer self);

  GtkWidget* headerBar_;
  // Shows the title, once the props give one.
  GtkWidget* windowTitle_{nullptr};
  std::shared_ptr<const HeaderBarShadowNode::ConcreteState> state_;
};

} // namespace rngtk
