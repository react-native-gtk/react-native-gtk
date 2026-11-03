#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk::adwaita {

// Shows a ViewSwitcherSidebar as an AdwViewSwitcherSidebar, which switches
// the view stack whose nativeID its props give, as a ViewSwitcher does, with
// its slots, "prefix" and "suffix", above and below the pages' rows, and
// sends onActivated as the user activates a page's row.
class ViewSwitcherSidebarComponentView : public ComponentView,
                                         public MountingTransactionObserving {
 public:
  explicit ViewSwitcherSidebarComponentView(RngtkView* view);
  ~ViewSwitcherSidebarComponentView() override;

  void mountingTransactionDidMount(
      const facebook::react::MountingTransaction& transaction) override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  void updateStack();
  // Null empties it.
  void setPrefix(RngtkView* prefix);
  void setSuffix(RngtkView* suffix);
  // Aligns `slot` as the sidebar fills it, and `previous`, which it replaces,
  // as before.
  static void align(RngtkView* previous, RngtkView* slot);

  static void onActivated(AdwViewSwitcherSidebar* sidebar, gpointer self);

  AdwViewSwitcherSidebar* const sidebar_;
  std::string stack_;
  RngtkView* prefix_{nullptr};
  RngtkView* suffix_{nullptr};
};

} // namespace rngtk::adwaita
