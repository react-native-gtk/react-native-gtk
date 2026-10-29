#include "ViewSwitcherSidebarComponentView.h"

#include "ViewStackComponentView.h"

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

namespace rngtk::adwaita {

using namespace facebook::react;

ViewSwitcherSidebarComponentView::ViewSwitcherSidebarComponentView(
    RngtkView* view)
    : ComponentView(view),
      sidebar_(ADW_VIEW_SWITCHER_SIDEBAR(adw_view_switcher_sidebar_new())) {
  g_signal_connect(sidebar_, "activated", G_CALLBACK(onActivated), this);
  setViewNativeChild(view_, GTK_WIDGET(sidebar_));
}

ViewSwitcherSidebarComponentView::~ViewSwitcherSidebarComponentView() {
  g_signal_handlers_disconnect_by_data(sidebar_, this);
  setViewNativeChild(view_, nullptr);
}

void ViewSwitcherSidebarComponentView::mountingTransactionDidMount(
    const MountingTransaction& /*transaction*/) {
  updateStack();
}

void ViewSwitcherSidebarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps =
      static_cast<const AdwViewSwitcherSidebarProps&>(*props);
  stack_ = newProps.stack;
  adw_view_switcher_sidebar_set_mode(
      sidebar_,
      newProps.mode == AdwViewSwitcherSidebarMode::Page
          ? ADW_SIDEBAR_MODE_PAGE
          : ADW_SIDEBAR_MODE_SIDEBAR);
  updateStack();
}

void ViewSwitcherSidebarComponentView::updateStack() {
  AdwViewStack* stack = ViewStackComponentView::find(stack_, GTK_WIDGET(view_));
  if (adw_view_switcher_sidebar_get_stack(sidebar_) != stack) {
    adw_view_switcher_sidebar_set_stack(sidebar_, stack);
  }
}

void ViewSwitcherSidebarComponentView::onActivated(
    AdwViewSwitcherSidebar* /*sidebar*/,
    gpointer self) {
  auto* sidebar = static_cast<ViewSwitcherSidebarComponentView*>(self);
  if (const auto* emitter =
          sidebar->eventEmitterAs<AdwViewSwitcherSidebarEventEmitter>()) {
    emitter->onActivated({});
  }
}

} // namespace rngtk::adwaita
