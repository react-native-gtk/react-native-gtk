#pragma once

#include "ViewSwitcherShadowNode.h"

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk::adwaita {

// Shows a ViewSwitcher as an AdwViewSwitcher, which switches the view stack
// whose nativeID its props give, once both are in the same window: it looks
// for it after each transaction, which may have mounted either. GTK sizes
// the view, as a header bar sizes its title widget.
class ViewSwitcherComponentView : public ComponentView,
                                  public MountingTransactionObserving {
 public:
  explicit ViewSwitcherComponentView(RngtkView* view);
  ~ViewSwitcherComponentView() override;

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

  AdwViewSwitcher* const switcher_;
  std::string stack_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
