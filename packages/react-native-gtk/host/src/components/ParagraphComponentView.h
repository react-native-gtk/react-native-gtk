#pragma once

#include "mounting/ComponentView.h"

#include <react/renderer/components/text/ParagraphShadowNode.h>

#include <memory>

namespace rngtk {

using namespace facebook::react;

// Draws a Text component's paragraph, laid out with the text layout manager
// that measured it, so it is drawn exactly as it was measured.
class ParagraphComponentView : public ComponentView {
 public:
  using ComponentView::ComponentView;

 protected:
  void updateState(const State::Shared& state, const State::Shared& oldState)
      override;
  // Lays the text out again when its state or the paragraph's layout changed.
  void finalizeUpdates(UpdateMask updateMask) override;

 private:
  std::shared_ptr<const ParagraphShadowNode::ConcreteState> state_;
};

} // namespace rngtk
