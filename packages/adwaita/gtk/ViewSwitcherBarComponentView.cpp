#include "ViewSwitcherBarComponentView.h"

#include "ViewStackComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

ViewSwitcherBarComponentView::ViewSwitcherBarComponentView(RngtkView* view)
    : ComponentView(view),
      bar_(ADW_VIEW_SWITCHER_BAR(adw_view_switcher_bar_new())) {
  setViewNativeChild(view_, GTK_WIDGET(bar_));
}

ViewSwitcherBarComponentView::~ViewSwitcherBarComponentView() {
  setViewNativeChild(view_, nullptr);
}

void ViewSwitcherBarComponentView::mountingTransactionDidMount(
    const MountingTransaction& /*transaction*/) {
  updateStack();
}

void ViewSwitcherBarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwViewSwitcherBarProps&>(*props);
  stack_ = newProps.stack;
  adw_view_switcher_bar_set_reveal(bar_, newProps.reveal);
  updateStack();
}

void ViewSwitcherBarComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ViewSwitcherBarComponentView::updateStack() {
  AdwViewStack* stack = ViewStackComponentView::find(stack_, GTK_WIDGET(view_));
  if (adw_view_switcher_bar_get_stack(bar_) != stack) {
    adw_view_switcher_bar_set_stack(bar_, stack);
  }
}

} // namespace rngtk::adwaita
