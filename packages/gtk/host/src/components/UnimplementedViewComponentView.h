#pragma once

#include <rngtk/ComponentView.h>

namespace rngtk {

// The view of a component no package registers, as iOS's
// RCTUnimplementedViewComponentView: it logs the component's name, in every
// build, and development builds show it over a red background. Its children
// mount in it as in a plain view. Main thread only.
class UnimplementedViewComponentView : public ComponentView {
 public:
  explicit UnimplementedViewComponentView(RngtkView* view);
  ~UnimplementedViewComponentView() override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

#ifdef RNGTK_DEV
 private:
  GtkWidget* label_;
#endif
};

} // namespace rngtk
