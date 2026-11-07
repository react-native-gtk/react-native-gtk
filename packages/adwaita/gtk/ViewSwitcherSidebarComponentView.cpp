#include "ViewSwitcherSidebarComponentView.h"

#include "ViewStackComponentView.h"

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

#include <glog/logging.h>
#include <rngtk/Slot.h>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

// As wide as the sidebar gives it, and as tall as what it holds.
constexpr HeldAlignment kSlotAlignment{.vertical = GTK_ALIGN_START};

} // namespace

ViewSwitcherSidebarComponentView::ViewSwitcherSidebarComponentView(
    RngtkView* view)
    : ComponentView(view),
      sidebar_(ADW_VIEW_SWITCHER_SIDEBAR(adw_view_switcher_sidebar_new())),
      prefix_(
          kSlotAlignment,
          [this](GtkWidget* prefix) {
            adw_view_switcher_sidebar_set_prefix(sidebar_, prefix);
          }),
      suffix_(kSlotAlignment, [this](GtkWidget* suffix) {
        adw_view_switcher_sidebar_set_suffix(sidebar_, suffix);
      }) {
  g_signal_connect(sidebar_, "activated", G_CALLBACK(onActivated), this);
  setViewNativeChild(view_, GTK_WIDGET(sidebar_));
}

ViewSwitcherSidebarComponentView::~ViewSwitcherSidebarComponentView() {
  g_signal_handlers_disconnect_by_data(sidebar_, this);
  prefix_.set(nullptr);
  suffix_.set(nullptr);
  setViewNativeChild(view_, nullptr);
}

void ViewSwitcherSidebarComponentView::mountChild(
    RngtkView* child,
    int /*index*/) {
  const auto slot = slotName(child);
  if (slot == "prefix") {
    prefix_.set(child);
  } else if (slot == "suffix") {
    suffix_.set(child);
  } else {
    LOG(WARNING) << "A ViewSwitcherSidebar's children must be its slots";
  }
}

void ViewSwitcherSidebarComponentView::unmountChild(
    RngtkView* child,
    int /*index*/) {
  if (child == prefix_.get()) {
    prefix_.set(nullptr);
  } else if (child == suffix_.get()) {
    suffix_.set(nullptr);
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
