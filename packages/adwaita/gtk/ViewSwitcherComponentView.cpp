#include "ViewSwitcherComponentView.h"

#include "ViewStackComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

ViewSwitcherComponentView::ViewSwitcherComponentView(RngtkView* view)
    : ComponentView(view),
      switcher_(ADW_VIEW_SWITCHER(adw_view_switcher_new())) {
  setViewNativeChild(view_, GTK_WIDGET(switcher_));
}

ViewSwitcherComponentView::~ViewSwitcherComponentView() {
  setViewNativeChild(view_, nullptr);
}

void ViewSwitcherComponentView::mountingTransactionDidMount(
    const MountingTransaction& /*transaction*/) {
  updateStack();
}

void ViewSwitcherComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwViewSwitcherProps&>(*props);
  stack_ = newProps.stack;
  adw_view_switcher_set_policy(
      switcher_,
      newProps.policy == facebook::react::AdwViewSwitcherPolicy::Wide
          ? ADW_VIEW_SWITCHER_POLICY_WIDE
          : ADW_VIEW_SWITCHER_POLICY_NARROW);
  updateStack();
}

void ViewSwitcherComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ViewSwitcherComponentView::updateStack() {
  AdwViewStack* stack = ViewStackComponentView::find(stack_, GTK_WIDGET(view_));
  if (adw_view_switcher_get_stack(switcher_) != stack) {
    adw_view_switcher_set_stack(switcher_, stack);
  }
}

} // namespace rngtk::adwaita
