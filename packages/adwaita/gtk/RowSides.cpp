#include "RowSides.h"

#include <rngtk/Slot.h>

#include <glog/logging.h>

#include <algorithm>

namespace rngtk::adwaita {

namespace {

// As large as what it holds: GTK would stretch it to the row's height.
constexpr HeldAlignment kSideAlignment{
    .horizontal = GTK_ALIGN_START,
    .vertical = GTK_ALIGN_CENTER};

} // namespace

RowSides::RowSides(AdwActionRow* row)
    : prefixes_(
          HeldViews::Adds::First,
          kSideAlignment,
          [row](GtkWidget* slot) { adw_action_row_add_prefix(row, slot); },
          [row](GtkWidget* slot) { adw_action_row_remove(row, slot); }),
      suffixes_(
          HeldViews::Adds::Last,
          kSideAlignment,
          [row](GtkWidget* slot) { adw_action_row_add_suffix(row, slot); },
          [row](GtkWidget* slot) { adw_action_row_remove(row, slot); }) {}

void RowSides::mountChild(RngtkView* child, int index) {
  const auto slot = slotName(child);
  if (slot != "prefix" && slot != "suffix") {
    LOG(WARNING) << "A row's children must be its slots";
  }
  // Every child, so the indexes of those after it stay React's.
  children_.insert(
      children_.begin() +
          std::clamp(index, 0, static_cast<int>(children_.size())),
      child);
  pack();
}

void RowSides::unmountChild(RngtkView* child) {
  std::erase(children_, child);
  pack();
}

void RowSides::clear() {
  prefixes_.set({});
  suffixes_.set({});
}

void RowSides::pack() {
  prefixes_.set(slotsNamed(children_, "prefix"));
  suffixes_.set(slotsNamed(children_, "suffix"));
}

} // namespace rngtk::adwaita
