#pragma once

// Which widget has the keyboard focus, as React Native's focus and blur events
// report it: the window's focus widget. A window keeps it while another
// window, such as a file chooser, makes it inactive, which GTK's focus
// controllers and state flags take as the focus leaving, and coming back as it
// ends, and while an alert in the window has the focus (`keepKeyboardFocus`).
// Android and iOS keep a view's focus then, and so does this.

#include <adwaita.h>
#include <gtk/gtk.h>
#include <rngtk/KeyboardFocusWatch.h>

namespace rngtk {

// Keeps the focus of `window` the views' while `dialog`, which it presents,
// has it, until it closes: as an alert's window would, which takes the focus
// and gives it back.
void keepKeyboardFocus(GtkWindow* window, AdwDialog* dialog);

} // namespace rngtk
