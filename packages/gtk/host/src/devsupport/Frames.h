#pragma once

#include <gtk/gtk.h>

#include <functional>

namespace rngtk {

// When what a widget shows has reached the compositor, for what drives the
// app (DevelopmentAids.cpp, DrivenClient.cpp), in development builds.

// Calls `drawn` once, after the frame that first draws the surface's
// content, the views of React's first mount.
void whenFirstDrawn(GtkWidget* surfaceView, std::function<void()> drawn);

// Draws the widget's window, and calls `shown` once that frame shows on the
// screen: what the app has committed until now has mounted, and has been
// laid out and drawn, as the mounts queued before go first. That is when the
// frame after it starts, which the frame clock holds until the compositor
// has shown the one before.
void onceNextFrameShows(GtkWidget* widget, std::function<void()> shown);

} // namespace rngtk
