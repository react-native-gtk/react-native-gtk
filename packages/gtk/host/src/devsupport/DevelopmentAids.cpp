#include <glib-unix.h>

#include <csignal>
#include "devsupport/DevelopmentAids.h"
#include "devsupport/Frames.h"

#include <iostream>

namespace rngtk {

namespace {

// Closes the dialog open over the window, if any, and destroys the window,
// which ends the app. Destroyed, not closed, as libadwaita's windows close a
// dialog shown in them (AdwDialog) instead of themselves.
void closeWindows(GtkWidget* surfaceView) {
  auto* window = GTK_WINDOW(gtk_widget_get_root(surfaceView));
  if (window == nullptr) {
    return;
  }
  GListModel* toplevels = gtk_window_get_toplevels();
  for (guint i = 0; i < g_list_model_get_n_items(toplevels); ++i) {
    auto* toplevel = GTK_WINDOW(g_list_model_get_item(toplevels, i));
    if (gtk_window_get_transient_for(toplevel) == window &&
        gtk_widget_get_mapped(GTK_WIDGET(toplevel))) {
      gtk_window_close(toplevel);
    }
    // The list keeps its own reference.
    g_object_unref(toplevel);
  }
  gtk_window_destroy(window);
}

// SIGUSR1: says once what the app has committed shows.
gboolean drawOnSignal(gpointer data) {
  onceNextFrameShows(
      GTK_WIDGET(data), [] { std::cerr << "RNGTK_DRIVEN: drawn\n"; });
  return G_SOURCE_CONTINUE;
}

} // namespace

void startDevelopmentAids(GtkWidget* surfaceView) {
  if (g_getenv("RNGTK_DRIVEN") == nullptr) {
    return;
  }
  g_unix_signal_add(SIGUSR1, drawOnSignal, surfaceView);
  g_unix_signal_add(
      SIGTERM,
      [](gpointer data) -> gboolean {
        closeWindows(GTK_WIDGET(data));
        return G_SOURCE_REMOVE;
      },
      surfaceView);
  whenFirstDrawn(surfaceView, [] { std::cerr << "RNGTK_DRIVEN: ready\n"; });
}

} // namespace rngtk
