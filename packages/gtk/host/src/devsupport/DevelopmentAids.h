#pragma once

#include <gtk/gtk.h>

namespace rngtk {

// Development aids, to check the host without a person at the screen, in
// development (Debug) builds only (RNGTK_DEV): they save what the app shows.
// Input, and resizing the window, come from what drives the app, such as the
// driver, through the compositor, as a person's do.
// - RNGTK_SCREENSHOT=<file.png> saves the window as it shows, its title bar
//   included and its shadow left out, with what shows over the surface, such
//   as LogBox, to that file a second after it first draws React's first
//   views, or the dialog open over it, then closes the window.
//   RNGTK_SCREENSHOT_DELAY=<milliseconds> sets another time.
// - RNGTK_ACCESSIBILITY_TREE=<file.txt> saves the accessibility tree of the
//   app's windows to that file at the same time, as assistive technologies
//   read it over AT-SPI, with what the app announced (AccessibilityTree) and
//   the cursor under the pointer, then closes the window.
// - RNGTK_SCREENSHOT_ON_SIGNAL=1 leaves when to what drives the app, such as
//   the screenshot tests: the host logs "RNGTK_SCREENSHOT_ON_SIGNAL: ready"
//   once the surface has drawn React's first views, then saves the screenshot
//   on each SIGUSR1 and the tree on each SIGUSR2, after the next frame, so
//   that they show what the app committed before the signal, logging
//   "RNGTK_SCREENSHOT: saved" and "RNGTK_ACCESSIBILITY_TREE: saved" when each
//   is written, and closes the window on SIGTERM.
//
// Starts the aids the environment asks for. Call once the app's JavaScript
// runs.
void startDevelopmentAids(GtkWidget* surfaceView);

} // namespace rngtk
