#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>

namespace rngtk::adwaita {

// Shows a StatusPage as an AdwStatusPage, which fills the view, with its icon,
// title and description, and its slot, "child", as large as what it holds,
// which it centers below them.
class StatusPageComponentView : public ComponentView {
 public:
  explicit StatusPageComponentView(RngtkView* view);
  ~StatusPageComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  void setChild(RngtkView* child);

  AdwStatusPage* const statusPage_;
  RngtkView* child_{nullptr};
};

} // namespace rngtk::adwaita
