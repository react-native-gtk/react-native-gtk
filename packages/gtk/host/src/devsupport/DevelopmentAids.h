#pragma once

#include <gtk/gtk.h>

namespace rngtk {

// Development aids, for what drives the app without a person at the screen,
// such as the driver, in development (Debug) builds only (RNGTK_DEV). Input,
// resizing the window, screenshots, the cursor and the accessibility tree come
// through the compositor and the accessibility bus, as they do for a person
// and their assistive technologies; the app says when what it committed
// shows, which only it knows.
// - RNGTK_DRIVEN=1: the host logs "RNGTK_DRIVEN: ready" once the surface has
//   drawn React's first views. On each SIGUSR1, it draws what the app has
//   committed, and logs "RNGTK_DRIVEN: drawn" once that frame is on the
//   screen, for a screenshot or an accessibility tree of it. It closes the
//   window on SIGTERM.
//
// Starts the aids the environment asks for. Call once the app's JavaScript
// runs.
void startDevelopmentAids(GtkWidget* surfaceView);

} // namespace rngtk
