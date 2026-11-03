#include "ViewSwitcherSidebarComponentView.h"

#include "ViewStackComponentView.h"
#include "ViewSwitcherSidebarSlotComponentView.h"

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

#include <glog/logging.h>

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
  for (RngtkView* child : {prefix_, suffix_}) {
    if (child != nullptr) {
      setSlot(child, false);
    }
  }
  setViewNativeChild(view_, nullptr);
}

void ViewSwitcherSidebarComponentView::mountChild(
    RngtkView* child,
    int /*index*/) {
  if (dynamic_cast<ViewSwitcherSidebarSlotComponentView*>(
          componentViewOf(child)) == nullptr) {
    LOG(WARNING) << "A ViewSwitcherSidebar's children must be its slots";
    return;
  }
  setSlot(child, true);
}

void ViewSwitcherSidebarComponentView::unmountChild(
    RngtkView* child,
    int /*index*/) {
  if (child == prefix_ || child == suffix_) {
    setSlot(child, false);
  }
}

void ViewSwitcherSidebarComponentView::setSlot(RngtkView* child, bool mounted) {
  const auto slot =
      static_cast<ViewSwitcherSidebarSlotComponentView*>(componentViewOf(child))
          ->slot();
  GtkWidget* widget = mounted ? GTK_WIDGET(child) : nullptr;
  switch (slot) {
    case AdwViewSwitcherSidebarSlotSlot::Prefix:
      prefix_ = mounted ? child : nullptr;
      adw_view_switcher_sidebar_set_prefix(sidebar_, widget);
      break;
    case AdwViewSwitcherSidebarSlotSlot::Suffix:
      suffix_ = mounted ? child : nullptr;
      adw_view_switcher_sidebar_set_suffix(sidebar_, widget);
      break;
  }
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
