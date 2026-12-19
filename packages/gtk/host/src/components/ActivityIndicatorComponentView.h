#pragma once

#include <rngtk/ComponentView.h>

namespace rngtk {

// Drives libadwaita's spinner for an ActivityIndicator view, as iOS's
// RCTActivityIndicatorViewComponentView drives its indicator: animating,
// hidesWhenStopped and color. An AdwSpinner spins whenever it shows, so a
// stopped indicator that still shows draws the spinner's paintable without
// a widget to animate it. Each is drawn at the view's size, which
// ActivityIndicator sets from its `size`. Main thread only.
class ActivityIndicatorComponentView : public ComponentView {
 public:
  explicit ActivityIndicatorComponentView(RngtkView* view);
  ~ActivityIndicatorComponentView() override;

  // The spinner, or the stopped spinner's image, which describe their role.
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
  GtkWidget* stopped_;
  // Which of them shows, or null while neither does.
  GtkWidget* shown_{spinner_};
};

} // namespace rngtk
