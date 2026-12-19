#include "PopoverComponentView.h"

#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/Slot.h>

namespace rngtk::widgets {

using namespace facebook::react;

PopoverComponentView::PopoverComponentView(RngtkView* view)
    : ComponentView(view) {
  // It follows the view, which presents it as it is allocated.
  gtk_widget_set_parent(GTK_WIDGET(slot_.popover()), GTK_WIDGET(view_));
  g_signal_connect(slot_.popover(), "closed", G_CALLBACK(onClosed), this);
  g_signal_connect(view_, "map", G_CALLBACK(onViewMapped), this);
}

PopoverComponentView::~PopoverComponentView() {
  g_signal_handlers_disconnect_by_data(view_, this);
  g_signal_handlers_disconnect_by_data(slot_.popover(), this);
  gtk_popover_popdown(slot_.popover());
  slot_.set(nullptr);
  gtk_widget_unparent(GTK_WIDGET(slot_.popover()));
}

void PopoverComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setVisible") {
    visible_ = args[0].asBool();
    updateVisibility();
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void PopoverComponentView::mountChild(RngtkView* child, int index) {
  if (slotName(child) != "popover") {
    ComponentView::mountChild(child, index);
    return;
  }
  slot_.set(child);
  updateVisibility();
}

void PopoverComponentView::unmountChild(RngtkView* child, int index) {
  if (child != slot_.get()) {
    ComponentView::unmountChild(child, index);
    return;
  }
  // JavaScript unmounts what it shows as it hides it, which asks nothing,
  // whichever of the two the mount applies first.
  visible_ = false;
  gtk_popover_popdown(slot_.popover());
  slot_.set(nullptr);
}

void PopoverComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const bool visible = static_cast<const GtkPopoverProps&>(*props).visible;
  // Only as they change, so a mount that changes other parts doesn't show
  // again a popover GTK closed.
  if (!props_ || propsAs<GtkPopoverProps>().visible != visible) {
    visible_ = visible;
  }
}

void PopoverComponentView::finalizeUpdates(UpdateMask /*updateMask*/) {
  updateVisibility();
}

void PopoverComponentView::updateVisibility() {
  GtkPopover* popover = slot_.popover();
  const bool shown = gtk_widget_get_visible(GTK_WIDGET(popover));
  if (visible_ && !shown) {
    // Once in a window (onViewMapped), with what it shows.
    if (gtk_widget_get_mapped(GTK_WIDGET(view_)) && slot_.get() != nullptr) {
      gtk_popover_popup(popover);
    }
  } else if (!visible_ && shown) {
    gtk_popover_popdown(popover);
  }
}

void PopoverComponentView::onViewMapped(GtkWidget* /*view*/, gpointer self) {
  static_cast<PopoverComponentView*>(self)->updateVisibility();
}

void PopoverComponentView::onClosed(GtkPopover* /*popover*/, gpointer self) {
  auto* popover = static_cast<PopoverComponentView*>(self);
  // A popdown its props asked for asks nothing.
  if (!popover->visible_) {
    return;
  }
  popover->visible_ = false;
  if (const auto* emitter = popover->eventEmitterAs<GtkPopoverEventEmitter>()) {
    emitter->onRequestClose({});
  }
}

} // namespace rngtk::widgets
