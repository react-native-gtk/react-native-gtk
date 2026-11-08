#pragma once

#include <gtk/gtk.h>

namespace rngtk {

// Development aids, to check the host without a person at the screen, in
// development (Debug) builds only (RNGTK_DEV). Input comes from what drives
// the app, such as the driver, as real input through the compositor. Once the
// surface has drawn React's first views:
// - RNGTK_RESIZE=<width>,<height>[;<width>,<height>...] resizes the window
//   to those sizes, its title bar included, one after the other, as the user
//   would, down to its minimum size. Only a compositor that lets windows
//   choose their size, unlike Weston's kiosk shell, resizes it.
// - RNGTK_SCREENSHOT=<file.png> saves the window's content, the surface and
//   what shows over it, such as LogBox, to that file once it has settled (a
//   second after it first draws, or after the last resize), or the dialog
//   open over it, then closes the window.
//   RNGTK_SCREENSHOT_DELAY=<milliseconds> sets another time.
// - RNGTK_ACCESSIBILITY_TREE=<file.txt> saves the accessibility tree of the
//   app's windows to that file at the same time, as assistive technologies
//   read it over AT-SPI, with what the app announced (AccessibilityTree) and
//   the cursor under the pointer, then closes the window.
// - RNGTK_SCREENSHOT_ON_SIGNAL=1 leaves when to what drives the app, such as
//   the screenshot tests: the host logs "RNGTK_SCREENSHOT_ON_SIGNAL: ready"
//   once the surface has drawn React's first views, and the window has
//   settled after RNGTK_RESIZE's resizes, then saves the screenshot
//   on each SIGUSR1 and the tree on each SIGUSR2, after the next frame, so
//   that they show what the app committed before the signal, logging
//   "RNGTK_SCREENSHOT: saved" and "RNGTK_ACCESSIBILITY_TREE: saved" when each
//   is written, and closes the window on SIGTERM.
//
// Starts the aids the environment asks for. Call once the app's JavaScript
// runs.
void startDevelopmentAids(GtkWindow* window, GtkWidget* surfaceView);

} // namespace rngtk
