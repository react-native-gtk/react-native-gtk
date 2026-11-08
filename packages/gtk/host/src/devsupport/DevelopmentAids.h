#pragma once

#include <gtk/gtk.h>

namespace rngtk {

// Development aids, for what drives the app without a person at the screen,
// such as the driver, in development (Debug) builds only (RNGTK_DEV). Input,
// resizing the window and screenshots come through the compositor, as a
// person's input and eyes do; the app says when what it committed shows, and
// what assistive technologies read.
// - RNGTK_DRIVEN=1: the host logs "RNGTK_DRIVEN: ready" once the surface has
//   drawn React's first views. On each SIGUSR1, it draws what the app has
//   committed, and logs "RNGTK_DRIVEN: drawn" once that frame is on the
//   screen, for a screenshot of it. It closes the window on SIGTERM.
// - RNGTK_ACCESSIBILITY_TREE=<file.txt>, with RNGTK_DRIVEN: on each SIGUSR2,
//   the host saves the accessibility tree of the app's windows to that file,
//   as assistive technologies read it over AT-SPI, with what the app
//   announced (AccessibilityTree) and the cursor under the pointer, which
//   screenshots leave out, after the next frame, and logs
//   "RNGTK_ACCESSIBILITY_TREE: saved".
//
// Starts the aids the environment asks for. Call once the app's JavaScript
// runs.
void startDevelopmentAids(GtkWidget* surfaceView);

} // namespace rngtk
