#pragma once

#include <rngtk/ComponentView.h>

namespace rngtk {

// Drives the GtkSpinner of an ActivityIndicator view, as iOS's
// RCTActivityIndicatorViewComponentView drives its indicator: animating,
// hidesWhenStopped and color. Main thread only.
class ActivityIndicatorComponentView : public ComponentView {
 public:
  explicit ActivityIndicatorComponentView(RngtkView* view);
  ~ActivityIndicatorComponentView() override;

  // The GtkSpinner, which describes its role and state.
  GtkAccessible* accessibilityElement() const override;
  void themeColorsChanged() override {
    updateProps(props_, props_);
  }

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  GtkWidget* spinner_;
};

} // namespace rngtk
