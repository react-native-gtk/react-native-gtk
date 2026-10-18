#pragma once

#include "mounting/ComponentView.h"

namespace rngtk {

// Draws a Text component's paragraph, laid out with the text layout manager
// that measured it, so it is drawn exactly as it was measured.
class ParagraphComponentView : public ComponentView {
 public:
  using ComponentView::ComponentView;

  void update(const facebook::react::ShadowView& shadowView) override;
};

} // namespace rngtk
