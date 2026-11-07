#pragma once

// Slots: what a component whose GTK widget holds React content wraps each
// part of it in, in JavaScript (`Slot`, from `@react-native-gtk/gtk/slot`).
// Part of the host's public API, versioned with the platform.

#include <rngtk/View.h>

#include <functional>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace rngtk {

// The name of the slot `view` fills, such as a header bar's "start", which its
// container puts it in from mountChild, or none if it is not a Slot. GTK sizes
// a slot as SizedByGtk says: along each axis its container fills it on, as
// GTK_ALIGN_FILL does, at what GTK allocates it, and along the others at the
// size of what it holds. The container sets its alignment as it holds it, in
// mountChild, and the host fills it again as the container lets it go.
std::optional<std::string> slotName(RngtkView* view);

// Those of `children` that fill the slot named `name`, in their order.
std::vector<RngtkView*> slotsNamed(
    const std::vector<RngtkView*>& children,
    std::string_view name);

// The slots a GTK widget holds many of in one place (`Slots` in JavaScript),
// as a header bar holds its start's widgets, each added with the widget's own
// call, so the theme spaces them. That call puts a slot after those it holds
// (`Adds::Last`), as adw_header_bar_pack_start does, or before them
// (`Adds::First`), as adw_header_bar_pack_end does, and none puts one between
// them: PackedSlots keeps them in React's order by adding again those after
// a slot that comes or goes, or before it. Main thread only.
class PackedSlots {
 public:
  enum class Adds { Last, First };
  using Call = std::function<void(GtkWidget* slot)>;

  // `add` also sets the slot's alignment, as the container holds it.
  PackedSlots(Adds adds, Call add, Call remove);

  // Holds `slots`, in their order, removing and adding only those whose
  // places change. One that moves with the keyboard focus keeps it. The
  // container sets none before it lets its widget go.
  void set(std::vector<RngtkView*> slots);

 private:
  const Adds adds_;
  const Call add_;
  const Call remove_;
  std::vector<RngtkView*> slots_;
};

} // namespace rngtk
