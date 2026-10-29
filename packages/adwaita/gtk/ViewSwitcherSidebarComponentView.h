#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk {

using namespace facebook::react;

// Shows a ViewSwitcherSidebar as an AdwViewSwitcherSidebar, which switches
// the view stack whose nativeID its props give, as a ViewSwitcher does, and
// sends onActivated as the user activates a page's row.
class ViewSwitcherSidebarComponentView : public ComponentView,
                                         public MountingTransactionObserving {
 public:
  explicit ViewSwitcherSidebarComponentView(RngtkView* view);
  ~ViewSwitcherSidebarComponentView() override;

  void mountingTransactionDidMount(
      const MountingTransaction& transaction) override;

 protected:
  void updateProps(const Props::Shared& props, const Props::Shared& oldProps)
      override;

 private:
  void updateStack();

  static void onActivated(AdwViewSwitcherSidebar* sidebar, gpointer self);

  AdwViewSwitcherSidebar* const sidebar_;
  std::string stack_;
};

} // namespace rngtk
