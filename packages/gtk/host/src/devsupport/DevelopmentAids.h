#pragma once

#include "input/SurfacePointerHandler.h"
#include "input/SurfaceTouchHandler.h"

#include <gtk/gtk.h>

namespace rngtk {

// Development aids, to check the host without a person at the screen, in
// development (Debug) builds only (RNGTK_DEV). Once the surface has drawn
// React's first views, they resize the window, then type, then hover, then
// click, then move the focus:
// - RNGTK_RESIZE=<width>,<height>[;<width>,<height>...] resizes the window
//   to those sizes, its title bar included, one after the other, as the user
//   would, down to its minimum size. Only a compositor that lets windows
//   choose their size, unlike Weston's kiosk shell, resizes it.
// - RNGTK_TYPE=<text> types the text into the focused text input, through
//   GTK's editing API rather than key events (so without onKeyPress). A
//   newline presses Return.
// - RNGTK_HOVER=<x>,<y>[;<x>,<y>...] moves the mouse pointer to those points
//   of the surface, one after the other, and leaves it on the last.
// - RNGTK_CLICK=<x>,<y>[,<milliseconds>[,<button>]][;<x>,<y>...] clicks
//   those points of the surface with the mouse, one after the other. Each
//   press lasts the given time (100 by default), with the given GDK button
//   (1, the primary, by default; 2 is the middle and 3 the secondary). A
//   native widget there that can be activated, such as a Switch's GtkSwitch,
//   is activated instead. While a dialog is open, such as
//   an alert's, the click activates its button at that point of the dialog.
// - RNGTK_FOCUS=<next|previous|activate>[;...] moves the keyboard focus as
//   Tab and Shift+Tab do, or activates the focused widget as Return does,
//   one after the other.
// - RNGTK_SCREENSHOT=<file.png> saves the window's content, the surface and
//   what shows over it, such as LogBox, to that file once it has settled (a
//   second after it first draws, or after the last input), or the dialog open
//   over it, then closes the window.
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
// The handlers must last until the window closes.
void startDevelopmentAids(
    GtkWindow* window,
    GtkWidget* surfaceView,
    SurfaceTouchHandler& touchHandler,
    SurfacePointerHandler& pointerHandler);

} // namespace rngtk
