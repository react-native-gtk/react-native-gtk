#pragma once

#include <gtk/gtk.h>

namespace rngtk {

// Whether the desktop asks for animations to be reduced, or turns them off.
inline bool prefersReducedMotion(GtkSettings* settings) {
  gboolean enableAnimations = TRUE;
  GtkReducedMotion reducedMotion = GTK_REDUCED_MOTION_NO_PREFERENCE;
  g_object_get(
      settings,
      "gtk-enable-animations",
      &enableAnimations,
      "gtk-interface-reduced-motion",
      &reducedMotion,
      nullptr);
  return enableAnimations == FALSE ||
      reducedMotion == GTK_REDUCED_MOTION_REDUCE;
}

} // namespace rngtk
