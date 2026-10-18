#pragma once

#include "mounting/ComponentView.h"

#include <react/renderer/mounting/ShadowView.h>

namespace rngtk {

using namespace facebook::react;

// Drives the GtkSpinner of an ActivityIndicator view, as iOS's
// RCTActivityIndicatorViewComponentView drives its indicator: animating,
// hidesWhenStopped and color. Main thread only.
class ActivityIndicatorComponentView : public ComponentView {
 public:
  explicit ActivityIndicatorComponentView(RngtkView* view);
  ~ActivityIndicatorComponentView() override;

  void update(const ShadowView& shadowView) override;

 private:
  GtkWidget* spinner_;
};

} // namespace rngtk
