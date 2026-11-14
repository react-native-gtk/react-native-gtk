#include "devsupport/Frames.h"

#include <utility>

namespace rngtk {

namespace {

using Task = std::function<void()>;

// Calls `task` once, on the first `signal` of the widget's frame clock from
// now.
void onNextClockSignal(GtkWidget* widget, const char* signal, Task task) {
  g_signal_connect(
      gtk_widget_get_frame_clock(widget),
      signal,
      G_CALLBACK(+[](GdkFrameClock* clock, gpointer data) {
        auto* task = static_cast<Task*>(data);
        g_signal_handlers_disconnect_by_data(clock, task);
        (*task)();
        delete task;
      }),
      new Task(std::move(task)));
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

} // namespace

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

void onceNextFrameShows(GtkWidget* widget, Task shown) {
  onNextClockSignal(
      widget, "after-paint", [widget, shown = std::move(shown)]() mutable {
        onNextClockSignal(widget, "update", std::move(shown));
        gdk_frame_clock_request_phase(
            gtk_widget_get_frame_clock(widget), GDK_FRAME_CLOCK_PHASE_UPDATE);
      });
  gtk_widget_queue_draw(widget);
}

} // namespace rngtk
