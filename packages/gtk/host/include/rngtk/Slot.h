#pragma once

// Slots: what a component whose GTK widget holds React content wraps each
// part of it in, in JavaScript (`Slot`, from `@react-native-gtk/gtk/slot`).
// Part of the host's public API, versioned with the platform.

#include <rngtk/View.h>

#include <optional>
#include <string>

namespace rngtk {

// The name of the slot `view` fills, such as a header bar's "start", which its
// container puts it in from mountChild, or none if it is not a Slot. GTK sizes
// a slot as SizedByGtk says: along each axis its container fills it on, as
// GTK_ALIGN_FILL does, at what GTK allocates it, and along the others at the
// size of what it holds. The container sets its alignment as it holds it, in
// mountChild, and the host fills it again as the container lets it go.
std::optional<std::string> slotName(RngtkView* view);

} // namespace rngtk
