#include "PopoverSlot.h"

namespace rngtk::widgets {

PopoverSlot::PopoverSlot(GtkAccessible* anchor)
    // A dialog to assistive technologies, as what it holds is to interact
    // with, rather than a plain container.
    : popover_(GTK_POPOVER(g_object_ref_sink(g_object_new(
          GTK_TYPE_POPOVER,
          "accessible-role",
          GTK_ACCESSIBLE_ROLE_DIALOG,
          nullptr)))),
      // As large as what it holds, which the popover then is.
      slot_(
          HeldAlignment{
              .horizontal = GTK_ALIGN_START,
              .vertical = GTK_ALIGN_START},
          [this](GtkWidget* widget) {
            gtk_popover_set_child(popover_, widget);
          }) {
  gtk_accessible_update_relation(
      GTK_ACCESSIBLE(popover_),
      GTK_ACCESSIBLE_RELATION_LABELLED_BY,
      anchor,
      nullptr,
      -1);
}

PopoverSlot::~PopoverSlot() {
  set(nullptr);
  g_clear_object(&popover_);
}

void PopoverSlot::set(RngtkView* slot) {
  if (slot == slot_.get()) {
    return;
  }
  if (slot_.get() != nullptr) {
    setViewTakesSurfaceInput(slot_.get(), false);
  }
  slot_.set(slot);
  if (slot != nullptr) {
    setViewTakesSurfaceInput(slot, true);
  }
}

} // namespace rngtk::widgets
