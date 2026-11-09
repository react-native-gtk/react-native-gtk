#include <glib-unix.h>

#include <csignal>
#include "devsupport/DevelopmentAids.h"

#include <functional>
#include <iostream>
#include <utility>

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

using Task = std::function<void()>;

// Calls `task` once, on the first `signal` of the surface's frame clock from
// now.
void onNextClockSignal(GtkWidget* surfaceView, const char* signal, Task task) {
  g_signal_connect(
      gtk_widget_get_frame_clock(surfaceView),
      signal,
      G_CALLBACK(+[](GdkFrameClock* clock, gpointer data) {
        auto* task = static_cast<Task*>(data);
        g_signal_handlers_disconnect_by_data(clock, task);
        (*task)();
        delete task;
      }),
      new Task(std::move(task)));
}

// Calls `task` once the window's next frame shows on the screen: what the app
// has committed until now has mounted, and has been laid out and drawn, as
// the mounts queued before go first. That is when the frame after it starts,
// which the frame clock holds until the compositor has shown the one before.
void onceNextFrameShows(GtkWidget* surfaceView, Task task) {
  onNextClockSignal(
      surfaceView,
      "after-paint",
      [surfaceView, task = std::move(task)]() mutable {
        onNextClockSignal(surfaceView, "update", std::move(task));
        gdk_frame_clock_request_phase(
            gtk_widget_get_frame_clock(surfaceView),
            GDK_FRAME_CLOCK_PHASE_UPDATE);
      });
  gtk_widget_queue_draw(surfaceView);
}

// SIGUSR1: says once what the app has committed shows.
gboolean drawOnSignal(gpointer data) {
  onceNextFrameShows(
      GTK_WIDGET(data), [] { std::cerr << "RNGTK_DRIVEN: drawn\n"; });
  return G_SOURCE_CONTINUE;
}

// What whenFirstDrawn waits with.
struct FirstDrawWatch {
  GtkWidget* surfaceView;
  Task drawn;
  gulong realizeHandler{0};
};

// Watches the surface's frame clock, once its window is realized, until a
// frame has drawn the surface's content.
void watchFrameClock(FirstDrawWatch* watch) {
  if (watch->realizeHandler != 0) {
    g_signal_handler_disconnect(watch->surfaceView, watch->realizeHandler);
  }
  g_signal_connect(
      gtk_widget_get_frame_clock(watch->surfaceView),
      "after-paint",
      G_CALLBACK(+[](GdkFrameClock* clock, gpointer data) {
        auto* watch = static_cast<FirstDrawWatch*>(data);
        if (gtk_widget_get_first_child(watch->surfaceView) == nullptr) {
          return;
        }
        g_signal_handlers_disconnect_by_data(clock, watch);
        watch->drawn();
        delete watch;
      }),
      watch);
}

// Calls `drawn` once, after the frame that first draws the surface's content,
// the views of React's first mount.
void whenFirstDrawn(GtkWidget* surfaceView, Task drawn) {
  auto* watch = new FirstDrawWatch{surfaceView, std::move(drawn)};
  if (gtk_widget_get_realized(surfaceView)) {
    watchFrameClock(watch);
    return;
  }
  watch->realizeHandler = g_signal_connect(
      surfaceView,
      "realize",
      G_CALLBACK(+[](GtkWidget* /*view*/, gpointer data) {
        watchFrameClock(static_cast<FirstDrawWatch*>(data));
      }),
      watch);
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
