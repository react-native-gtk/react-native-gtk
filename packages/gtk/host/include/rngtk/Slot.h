#pragma once

// Slots: what a component whose GTK widget holds React content wraps each
// part of it in, in JavaScript (`Slot`, from `@react-native-gtk/gtk/slot`).
// Part of the host's public API, versioned with the platform.

#include <rngtk/View.h>

#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace rngtk {

// The name of the slot `view` fills, such as a header bar's "start", which its
// container puts it in from mountChild, or none if it is not a Slot. GTK sizes
// a slot as SizedByGtk says: along each axis its container fills it on, as
// GTK_ALIGN_FILL does, at what GTK allocates it, and along the others at the
// size of what it holds. The container holds it with HeldView or HeldViews
// (<rngtk/HeldViews.h>), which align it.
std::optional<std::string> slotName(RngtkView* view);

// Those of `children` that fill the slot named `name`, in their order.
std::vector<RngtkView*> slotsNamed(
    const std::vector<RngtkView*>& children,
    std::string_view name);

} // namespace rngtk
