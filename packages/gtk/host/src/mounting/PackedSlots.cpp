#include <rngtk/Slot.h>

#include <algorithm>
#include <ranges>

namespace rngtk {

std::vector<RngtkView*> slotsNamed(
    const std::vector<RngtkView*>& children,
    std::string_view name) {
  std::vector<RngtkView*> slots;
  for (RngtkView* child : children) {
    if (slotName(child) == name) {
      slots.push_back(child);
    }
  }
  return slots;
}

PackedSlots::PackedSlots(Adds adds, Call add, Call remove)
    : adds_(adds), add_(std::move(add)), remove_(std::move(remove)) {}

void PackedSlots::set(std::vector<RngtkView*> slots) {
  // What stays: the slots before the first place that changes, as `add` puts
  // a slot after them, or those after the last, as it puts one before them.
  const auto kept = static_cast<size_t>(
      adds_ == Adds::Last
          ? std::ranges::mismatch(slots_, slots).in1 - slots_.begin()
          : std::ranges::mismatch(
                std::views::reverse(slots_), std::views::reverse(slots))
                    .in1 -
              slots_.rbegin());
  const size_t removed = slots_.size() - kept;
  const size_t added = slots.size() - kept;
  if (removed == 0 && added == 0) {
    return;
  }
  // The keyboard focus, which the window moves elsewhere once it draws if
  // the slot that holds it is removed, even to be added again.
  GtkWidget* focus = nullptr;
  if (removed > 0) {
    const size_t first = adds_ == Adds::Last ? kept : 0;
    if (GtkRoot* root = gtk_widget_get_root(GTK_WIDGET(slots_[first]))) {
      focus = gtk_root_get_focus(root);
    }
  }
  if (focus != nullptr) {
    g_object_ref(focus);
  }
  if (adds_ == Adds::Last) {
    for (size_t i = kept; i < slots_.size(); ++i) {
      remove_(GTK_WIDGET(slots_[i]));
    }
    for (size_t i = kept; i < slots.size(); ++i) {
      add_(GTK_WIDGET(slots[i]));
    }
  } else {
    for (size_t i = 0; i < removed; ++i) {
      remove_(GTK_WIDGET(slots_[i]));
    }
    for (size_t i = added; i-- > 0;) {
      add_(GTK_WIDGET(slots[i]));
    }
  }
  slots_ = std::move(slots);
  if (focus != nullptr) {
    // Setting it again keeps it where it is, back in the window, and a
    // text's selection, which grabbing the focus would select all of.
    if (GtkRoot* root = gtk_widget_get_root(focus)) {
      gtk_root_set_focus(root, focus);
    }
    g_object_unref(focus);
  }
}

} // namespace rngtk
