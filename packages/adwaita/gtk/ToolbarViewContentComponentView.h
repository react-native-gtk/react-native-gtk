#pragma once

#include "ToolbarViewContentShadowNode.h"

#include <rngtk/ComponentView.h>

#include <memory>

namespace rngtk {

// Shows a toolbar view's content, which GTK sizes, between the bars, and
// gives its shadow node each size GTK allocates it.
class ToolbarViewContentComponentView : public ComponentView {
 public:
  explicit ToolbarViewContentComponentView(RngtkView* view);
  ~ToolbarViewContentComponentView() override;

 protected:
  void updateState(const State::Shared& state, const State::Shared& oldState)
      override;

 private:
  void updateSize();

  std::shared_ptr<const ToolbarViewContentShadowNode::ConcreteState> state_;
  // The size GTK allocated last, or none before it has.
  Size size_;
};

} // namespace rngtk
