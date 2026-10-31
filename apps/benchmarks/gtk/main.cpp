#include "LinkedApp.h"

#include <glib-unix.h>
#include <gtk/gtk.h>
#include <rngtk/Host.h>

#include <csignal>
#include <cstdio>
#include <vector>

namespace {

// The time of each frame between SIGUSR1 and SIGUSR2, which go to
// BENCHMARK_FRAMES. Nothing ticks otherwise, so idle measurements stay idle.
std::vector<gint64> frameTimes;
GtkWidget* window = nullptr;
guint tickId = 0;

gboolean
onTick(GtkWidget* /*widget*/, GdkFrameClock* clock, gpointer /*data*/) {
  frameTimes.push_back(gdk_frame_clock_get_frame_time(clock));
  return G_SOURCE_CONTINUE;
}

gboolean startFrames(gpointer /*data*/) {
  GListModel* toplevels = gtk_window_get_toplevels();
  if (g_list_model_get_n_items(toplevels) > 0) {
    window = GTK_WIDGET(g_list_model_get_item(toplevels, 0));
    g_object_unref(window);
    frameTimes.clear();
    tickId = gtk_widget_add_tick_callback(window, onTick, nullptr, nullptr);
  }
  return G_SOURCE_CONTINUE;
}

gboolean stopFrames(gpointer /*data*/) {
  if (tickId != 0) {
    gtk_widget_remove_tick_callback(window, tickId);
    tickId = 0;
  }
  if (FILE* file = std::fopen(g_getenv("BENCHMARK_FRAMES"), "w")) {
    for (const gint64 time : frameTimes) {
      std::fprintf(file, "%ld\n", static_cast<long>(time));
    }
    std::fclose(file);
  }
  return G_SOURCE_CONTINUE;
}

} // namespace

int main(int argc, char** argv) {
  g_unix_signal_add(SIGUSR1, startFrames, nullptr);
  g_unix_signal_add(SIGUSR2, stopFrames, nullptr);
  rngtk::App app = rngtk::linkedApp();
  // What a release build bundles, relative to the executable.
  app.bundle = RNGTK_APP_BUNDLE;
  return rngtk::runHost(argc, argv, std::move(app));
}
