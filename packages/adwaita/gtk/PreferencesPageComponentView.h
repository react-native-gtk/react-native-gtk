#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <vector>

namespace rngtk::adwaita {

// Shows a PreferencesPage as an AdwPreferencesPage, which fills the view, with
// its description, read as plain text, and its children, PreferencesGroups,
// which it holds in their views' place, in their order, and scrolls. Main
// thread only.
class PreferencesPageComponentView : public ComponentView {
 public:
  explicit PreferencesPageComponentView(RngtkView* view);
  ~PreferencesPageComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  AdwPreferencesPage* const page_;
  // The children, in order.
  std::vector<RngtkView*> children_;
};

} // namespace rngtk::adwaita
