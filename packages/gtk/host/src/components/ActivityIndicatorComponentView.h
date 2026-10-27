#pragma once

#include <rngtk/ComponentView.h>

namespace rngtk {

using namespace facebook::react;

// Drives the GtkSpinner of an ActivityIndicator view, as iOS's
// RCTActivityIndicatorViewComponentView drives its indicator: animating,
// hidesWhenStopped and color. Main thread only.
class ActivityIndicatorComponentView : public ComponentView {
 public:
  explicit ActivityIndicatorComponentView(RngtkView* view);
  ~ActivityIndicatorComponentView() override;

  // The GtkSpinner, which describes its role and state.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateProps(const Props::Shared& props, const Props::Shared& oldProps)
      override;

 private:
  GtkWidget* spinner_;
};

} // namespace rngtk
