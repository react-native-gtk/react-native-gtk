#pragma once

// The window a package's dialogs belong to. Part of the host's public API,
// versioned with the platform.

#include <gtk/gtk.h>

namespace rngtk {

// The application's most recently focused window, the parent of the dialogs
// and launchers that native modules show, or null before it has one. Call on
// the main thread.
GtkWindow* activeAppWindow();

} // namespace rngtk
