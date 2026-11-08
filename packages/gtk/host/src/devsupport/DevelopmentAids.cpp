#include <glib-unix.h>

#include <csignal>
#include "devsupport/DevelopmentAids.h"

#include "devsupport/AccessibilityTree.h"

#include <functional>
#include <iostream>
#include <memory>
#include <string>
#include <utility>

namespace rngtk {

namespace {

// What RNGTK_ACCESSIBILITY_TREE reads, from the start, for the announcements.
std::unique_ptr<AccessibilityTree> accessibilityTree;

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

// The name of the cursor the window shows under the pointer, which screenshots
// leave out. Empty for the default, or with the pointer elsewhere.
std::string cursorUnderPointer(GtkWidget* surfaceView) {
  GtkNative* native = gtk_widget_get_native(surfaceView);
  if (native == nullptr) {
    return "";
  }
  GdkSurface* surface = gtk_native_get_surface(native);
  GdkSeat* seat =
      gdk_display_get_default_seat(gdk_surface_get_display(surface));
  GdkDevice* pointer = seat != nullptr ? gdk_seat_get_pointer(seat) : nullptr;
  double x = 0;
  double y = 0;
  if (pointer == nullptr ||
      !gdk_surface_get_device_position(surface, pointer, &x, &y, nullptr)) {
    return "";
  }
  double offsetX = 0;
  double offsetY = 0;
  gtk_native_get_surface_transform(native, &offsetX, &offsetY);
  for (GtkWidget* widget = gtk_widget_pick(
           GTK_WIDGET(native), x - offsetX, y - offsetY, GTK_PICK_DEFAULT);
       widget != nullptr;
       widget = gtk_widget_get_parent(widget)) {
    if (GdkCursor* cursor = gtk_widget_get_cursor(widget)) {
      const char* name = gdk_cursor_get_name(cursor);
      return name != nullptr ? name : "";
    }
  }
  return "";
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

// Calls `task` once, after the window's next frame, which a draw it queues
// makes: what the app has committed until now has mounted, and has been laid
// out and drawn, as the mounts queued before go first.
void afterNextFrame(GtkWidget* surfaceView, Task task) {
  onNextClockSignal(surfaceView, "after-paint", std::move(task));
  gtk_widget_queue_draw(surfaceView);
}

// Calls `task` once the window's next frame shows on the screen: when the
// frame after it starts, which the frame clock holds until the compositor
// has shown the one before.
void onceNextFrameShows(GtkWidget* surfaceView, Task task) {
  afterNextFrame(surfaceView, [surfaceView, task = std::move(task)]() mutable {
    onNextClockSignal(surfaceView, "update", std::move(task));
    gdk_frame_clock_request_phase(
        gtk_widget_get_frame_clock(surfaceView), GDK_FRAME_CLOCK_PHASE_UPDATE);
  });
}

// SIGUSR1: says once what the app has committed shows.
gboolean drawOnSignal(gpointer data) {
  onceNextFrameShows(
      GTK_WIDGET(data), [] { std::cerr << "RNGTK_DRIVEN: drawn\n"; });
  return G_SOURCE_CONTINUE;
}

// SIGUSR2: saves the accessibility tree of what the app has committed, with
// the cursor under the pointer, and says so.
gboolean saveAccessibilityTreeOnSignal(gpointer data) {
  if (accessibilityTree) {
    auto* surfaceView = GTK_WIDGET(data);
    afterNextFrame(surfaceView, [surfaceView] {
      g_object_ref(surfaceView);
      accessibilityTree->save(
          g_getenv("RNGTK_ACCESSIBILITY_TREE"),
          cursorUnderPointer(surfaceView),
          [surfaceView] {
            std::cerr << "RNGTK_ACCESSIBILITY_TREE: saved\n";
            g_object_unref(surfaceView);
          });
    });
  }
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
  if (g_getenv("RNGTK_ACCESSIBILITY_TREE") != nullptr) {
    accessibilityTree = std::make_unique<AccessibilityTree>();
  }
  g_unix_signal_add(SIGUSR1, drawOnSignal, surfaceView);
  g_unix_signal_add(SIGUSR2, saveAccessibilityTreeOnSignal, surfaceView);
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
