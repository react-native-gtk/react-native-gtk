#pragma once

#include "ViewSwitcherShadowNode.h"

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk::adwaita {

// Shows a ViewSwitcherBar as an AdwViewSwitcherBar, which switches the view
// stack whose nativeID its props give, as a ViewSwitcher does, and shows
// while its props reveal it. GTK sizes the view, as a toolbar view sizes its
// bars.
class ViewSwitcherBarComponentView : public ComponentView,
                                     public MountingTransactionObserving {
 public:
  explicit ViewSwitcherBarComponentView(RngtkView* view);
  ~ViewSwitcherBarComponentView() override;

  void mountingTransactionDidMount(
      const facebook::react::MountingTransaction& transaction) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  void updateStack();

  AdwViewSwitcherBar* const bar_;
  std::string stack_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
