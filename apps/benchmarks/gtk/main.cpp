#include "LinkedApp.h"

#include <glib-unix.h>
#include <gtk/gtk.h>
#include <rngtk/Host.h>

#include <csignal>
#include <cstdio>
#include <vector>

namespace {

// What GDK knows of each frame painted between SIGUSR1 and SIGUSR2, which goes
// to BENCHMARK_FRAMES. It only watches the frame clock, so it paints no frame
// the app would not have: nothing runs while the app is idle, and a frame that
// draws nothing doesn't count.
struct Frame {
  gint64 counter;
  // When the frame clock started the frame.
  gint64 frameTime;
  // When the compositor showed it, or 0 if it showed nothing new.
  gint64 presentationTime;
  gint64 refreshInterval;
};

std::vector<Frame> frames;
GdkFrameClock* clock = nullptr;
gulong paintHandler = 0;
// The next frame to read.
gint64 nextCounter = 0;
// Frames GDK forgot before they were read, as it keeps only so many.
gint64 lostFrames = 0;

// How long the compositor has to report the last frames.
constexpr guint kLastFramesMs = 100;

// Reads the frames GDK has finished with, in order.
void readFrames() {
  const gint64 start = gdk_frame_clock_get_history_start(clock);
  if (nextCounter < start) {
    lostFrames += start - nextCounter;
    nextCounter = start;
  }
  const gint64 current = gdk_frame_clock_get_frame_counter(clock);
  for (; nextCounter <= current; ++nextCounter) {
    GdkFrameTimings* timings = gdk_frame_clock_get_timings(clock, nextCounter);
    if (timings == nullptr || !gdk_frame_timings_get_complete(timings)) {
      return;
    }
    frames.push_back(
        {.counter = nextCounter,
         .frameTime = gdk_frame_timings_get_frame_time(timings),
         .presentationTime = gdk_frame_timings_get_presentation_time(timings),
         .refreshInterval = gdk_frame_timings_get_refresh_interval(timings)});
  }
}

void onAfterPaint(GdkFrameClock* /*clock*/, gpointer /*data*/) {
  readFrames();
}

gboolean startFrames(gpointer /*data*/) {
  GListModel* toplevels = gtk_window_get_toplevels();
  if (g_list_model_get_n_items(toplevels) > 0) {
    auto* window = GTK_WIDGET(g_list_model_get_item(toplevels, 0));
    clock = gtk_widget_get_frame_clock(window);
    g_object_unref(window);
    frames.clear();
    lostFrames = 0;
    nextCounter = gdk_frame_clock_get_frame_counter(clock) + 1;
    paintHandler = g_signal_connect(
        clock, "after-paint", G_CALLBACK(onAfterPaint), nullptr);
  }
  return G_SOURCE_CONTINUE;
}

gboolean writeFrames(gpointer /*data*/) {
  readFrames();
  if (FILE* file = std::fopen(g_getenv("BENCHMARK_FRAMES"), "w")) {
    std::fprintf(file, "lost %ld\n", static_cast<long>(lostFrames));
    for (const Frame& frame : frames) {
      std::fprintf(
          file,
          "%ld %ld %ld %ld\n",
          static_cast<long>(frame.counter),
          static_cast<long>(frame.frameTime),
          static_cast<long>(frame.presentationTime),
          static_cast<long>(frame.refreshInterval));
    }
    std::fclose(file);
  }
  return G_SOURCE_REMOVE;
}

gboolean stopFrames(gpointer /*data*/) {
  if (paintHandler != 0) {
    g_signal_handler_disconnect(clock, paintHandler);
    paintHandler = 0;
  }
  if (clock != nullptr) {
    g_timeout_add(kLastFramesMs, writeFrames, nullptr);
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
