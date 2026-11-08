#include <glib-unix.h>

#include <csignal>
#include "devsupport/DevelopmentAids.h"

#include "devsupport/AccessibilityTree.h"

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <iostream>
#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

namespace {

constexpr guint kResizeDelayMs = 400;
constexpr guint kTimeBetweenResizesMs = 500;
constexpr guint kScreenshotDelayMs = 1000;
constexpr guint kSettleTimeMs = 600;
constexpr guint kScreenshotRetryMs = 100;

// What RNGTK_ACCESSIBILITY_TREE reads, from the start, for the announcements.
std::unique_ptr<AccessibilityTree> accessibilityTree;

void runAfter(guint delayMs, std::function<void()> task) {
  using Task = std::function<void()>;
  g_timeout_add_full(
      G_PRIORITY_DEFAULT,
      delayMs,
      [](gpointer data) -> gboolean {
        (*static_cast<Task*>(data))();
        return G_SOURCE_REMOVE;
      },
      new Task(std::move(task)),
      [](gpointer data) { delete static_cast<Task*>(data); });
}

// Starts resizing `start` milliseconds after the surface first draws. Returns
// when the last resize happens.
guint scheduleResizes(
    GtkWindow* window,
    const std::string& sizes,
    guint start) {
  guint time = start;
  size_t position = 0;
  while (position < sizes.size()) {
    const size_t separator = std::min(sizes.find(';', position), sizes.size());
    const std::string text = sizes.substr(position, separator - position);
    position = separator + 1;
    int width = 0;
    int height = 0;
    if (std::sscanf(text.c_str(), "%d,%d", &width, &height) != 2) {
      std::cerr << "Sizes in RNGTK_RESIZE must be <width>,<height>, not "
                << text << '\n';
      continue;
    }
    // A shown window takes its new default size, as the user resizing it
    // would, down to its minimum size.
    runAfter(time, [window, width, height] {
      gtk_window_set_default_size(window, width, height);
    });
    time += kTimeBetweenResizesMs;
  }
  return time - kTimeBetweenResizesMs;
}

// The dialog open over `window`, such as an alert's, or null.
GtkWindow* openDialog(GtkWindow* window) {
  GListModel* toplevels = gtk_window_get_toplevels();
  GtkWindow* dialog = nullptr;
  for (guint i = 0; i < g_list_model_get_n_items(toplevels); ++i) {
    auto* toplevel = GTK_WINDOW(g_list_model_get_item(toplevels, i));
    if (gtk_window_get_transient_for(toplevel) == window &&
        gtk_widget_get_mapped(GTK_WIDGET(toplevel))) {
      dialog = toplevel;
    }
    // The list keeps its own reference.
    g_object_unref(toplevel);
  }
  return dialog;
}

// Adds to `popovers` the popovers open in `widget`, such as a menu
// button's, outermost first.
void collectOpenPopovers(GtkWidget* widget, std::vector<GtkWidget*>& popovers) {
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    if (GTK_IS_POPOVER(child) && gtk_widget_get_mapped(child)) {
      popovers.push_back(child);
    }
    collectOpenPopovers(child, popovers);
  }
}

// Where `popover`'s top left corner is in `window`'s coordinates: its
// surface's position, from its parent's, which the window's surface is or
// holds, and where each widget is in its surface.
std::optional<graphene_point_t> popoverPosition(
    GtkWidget* popover,
    GtkWindow* window) {
  graphene_point_t position{0, 0};
  GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(popover));
  double x = 0;
  double y = 0;
  gtk_native_get_surface_transform(GTK_NATIVE(popover), &x, &y);
  position.x += static_cast<float>(x);
  position.y += static_cast<float>(y);
  GdkSurface* windowSurface = gtk_native_get_surface(GTK_NATIVE(window));
  while (surface != windowSurface) {
    if (surface == nullptr || !GDK_IS_POPUP(surface)) {
      return std::nullopt;
    }
    position.x +=
        static_cast<float>(gdk_popup_get_position_x(GDK_POPUP(surface)));
    position.y +=
        static_cast<float>(gdk_popup_get_position_y(GDK_POPUP(surface)));
    surface = gdk_popup_get_parent(GDK_POPUP(surface));
  }
  gtk_native_get_surface_transform(GTK_NATIVE(window), &x, &y);
  position.x -= static_cast<float>(x);
  position.y -= static_cast<float>(y);
  return position;
}

// Saves the screenshot RNGTK_SCREENSHOT asks for. Returns false when the
// window has not been drawn yet.
bool saveScreenshot(GtkWidget* surfaceView) {
  auto* window = GTK_WINDOW(gtk_widget_get_root(surfaceView));
  // The window's content, the surface and what shows over it, such as
  // LogBox, on the window's background, as the window draws it: without its
  // title bar and shadow, with the popovers open over it, such as a menu. A
  // dialog open over the surface instead, as it is what shows.
  GtkWindow* dialog = openDialog(window);
  GtkWidget* drawn = GTK_WIDGET(dialog != nullptr ? dialog : window);
  GtkWidget* content =
      dialog != nullptr ? GTK_WIDGET(dialog) : gtk_window_get_child(window);
  graphene_rect_t viewport;
  if (!gtk_widget_compute_bounds(content, drawn, &viewport)) {
    std::cerr << "RNGTK_SCREENSHOT: nothing drawn yet, trying again\n";
    return false;
  }

  GdkPaintable* paintable = gtk_widget_paintable_new(drawn);
  GtkSnapshot* snapshot = gtk_snapshot_new();
  gdk_paintable_snapshot(
      paintable,
      snapshot,
      gtk_widget_get_width(drawn),
      gtk_widget_get_height(drawn));
  g_object_unref(paintable);
  std::vector<GtkWidget*> popovers;
  if (dialog == nullptr) {
    collectOpenPopovers(drawn, popovers);
  }
  for (GtkWidget* popover : popovers) {
    const auto position = popoverPosition(popover, window);
    if (!position) {
      std::cerr << "RNGTK_SCREENSHOT: a popover is not over the window\n";
      continue;
    }
    GdkPaintable* popoverPaintable = gtk_widget_paintable_new(popover);
    gtk_snapshot_save(snapshot);
    gtk_snapshot_translate(snapshot, &*position);
    gdk_paintable_snapshot(
        popoverPaintable,
        snapshot,
        gtk_widget_get_width(popover),
        gtk_widget_get_height(popover));
    gtk_snapshot_restore(snapshot);
    g_object_unref(popoverPaintable);
  }
  GskRenderNode* node = gtk_snapshot_free_to_node(snapshot);
  if (node == nullptr) {
    // The window has not been drawn yet, as can happen on a busy system.
    std::cerr << "RNGTK_SCREENSHOT: nothing drawn yet, trying again\n";
    return false;
  }

  GskRenderer* renderer = gtk_native_get_renderer(GTK_NATIVE(drawn));
  GdkTexture* texture = gsk_renderer_render_texture(renderer, node, &viewport);
  const char* path = g_getenv("RNGTK_SCREENSHOT");
  if (!gdk_texture_save_to_png(texture, path)) {
    std::cerr << "Could not save " << path << '\n';
  }
  g_object_unref(texture);
  gsk_render_node_unref(node);
  return true;
}

// Closes the dialog open over the window, if any, and destroys the window,
// which ends the app. Destroyed, not closed, as libadwaita's windows close a
// dialog shown in them (AdwDialog) instead of themselves.
void closeWindows(GtkWidget* surfaceView) {
  auto* window = GTK_WINDOW(gtk_widget_get_root(surfaceView));
  if (window == nullptr) {
    return;
  }
  if (GtkWindow* dialog = openDialog(window)) {
    gtk_window_close(dialog);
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

// Saves the accessibility tree RNGTK_ACCESSIBILITY_TREE asks for, with the
// cursor under the pointer, then calls `done`.
void saveAccessibilityTree(GtkWidget* surfaceView, std::function<void()> done) {
  g_object_ref(surfaceView);
  accessibilityTree->save(
      g_getenv("RNGTK_ACCESSIBILITY_TREE"),
      cursorUnderPointer(surfaceView),
      [surfaceView, done = std::move(done)] {
        done();
        g_object_unref(surfaceView);
      });
}

// Once the app has settled: saves what RNGTK_SCREENSHOT and
// RNGTK_ACCESSIBILITY_TREE ask for, then closes the window.
gboolean finish(gpointer data) {
  GtkWidget* surfaceView = GTK_WIDGET(data);
  if (g_getenv("RNGTK_SCREENSHOT") != nullptr && !saveScreenshot(surfaceView)) {
    g_timeout_add(kScreenshotRetryMs, finish, surfaceView);
    return G_SOURCE_REMOVE;
  }
  if (accessibilityTree) {
    saveAccessibilityTree(
        surfaceView, [surfaceView] { closeWindows(surfaceView); });
  } else {
    closeWindows(surfaceView);
  }
  return G_SOURCE_REMOVE;
}

// Saves the screenshot once the window has been drawn, and says so.
gboolean saveScreenshotOnceDrawn(gpointer data) {
  GtkWidget* surfaceView = GTK_WIDGET(data);
  if (!saveScreenshot(surfaceView)) {
    g_timeout_add(kScreenshotRetryMs, saveScreenshotOnceDrawn, surfaceView);
    return G_SOURCE_REMOVE;
  }
  std::cerr << "RNGTK_SCREENSHOT: saved\n";
  return G_SOURCE_REMOVE;
}

// Calls `task` once, after the window's next frame, which a draw it queues
// makes: what the app has committed until now has mounted, and has been laid
// out and drawn, as the mounts queued before go first.
void afterNextFrame(GtkWidget* surfaceView, std::function<void()> task) {
  using Task = std::function<void()>;
  g_signal_connect(
      gtk_widget_get_frame_clock(surfaceView),
      "after-paint",
      G_CALLBACK(+[](GdkFrameClock* clock, gpointer data) {
        auto* task = static_cast<Task*>(data);
        g_signal_handlers_disconnect_by_data(clock, task);
        (*task)();
        delete task;
      }),
      new Task(std::move(task)));
  gtk_widget_queue_draw(surfaceView);
}

// SIGUSR1, with RNGTK_SCREENSHOT_ON_SIGNAL: saves the screenshot of what the
// app has committed.
gboolean saveScreenshotOnSignal(gpointer data) {
  afterNextFrame(GTK_WIDGET(data), [data] { saveScreenshotOnceDrawn(data); });
  return G_SOURCE_CONTINUE;
}

// SIGUSR2, with RNGTK_SCREENSHOT_ON_SIGNAL: saves the accessibility tree of
// what the app has committed, and says so.
gboolean saveAccessibilityTreeOnSignal(gpointer data) {
  if (accessibilityTree) {
    auto* surfaceView = GTK_WIDGET(data);
    afterNextFrame(surfaceView, [surfaceView] {
      saveAccessibilityTree(surfaceView, [] {
        std::cerr << "RNGTK_ACCESSIBILITY_TREE: saved\n";
      });
    });
  }
  return G_SOURCE_CONTINUE;
}

// What whenFirstDrawn waits with.
struct FirstDrawWatch {
  GtkWidget* surfaceView;
  std::function<void()> drawn;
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
void whenFirstDrawn(GtkWidget* surfaceView, std::function<void()> drawn) {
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

// Starts the resizes the environment asks for, and the screenshot timer,
// counting from now.
void scheduleAids(GtkWindow* window, GtkWidget* surfaceView) {
  guint lastResize = 0;
  if (const char* sizes = g_getenv("RNGTK_RESIZE")) {
    lastResize = scheduleResizes(window, sizes, kResizeDelayMs);
  }
  if (g_getenv("RNGTK_SCREENSHOT_ON_SIGNAL") != nullptr) {
    // What drives the app takes its screenshots from now on, or once the
    // window has settled at the size of its last resize.
    const auto ready = [] {
      std::cerr << "RNGTK_SCREENSHOT_ON_SIGNAL: ready\n";
    };
    if (lastResize == 0) {
      ready();
    } else {
      runAfter(lastResize + kSettleTimeMs, [surfaceView, ready] {
        afterNextFrame(surfaceView, ready);
      });
    }
  } else if (
      g_getenv("RNGTK_SCREENSHOT") != nullptr ||
      g_getenv("RNGTK_ACCESSIBILITY_TREE") != nullptr) {
    const char* delay = g_getenv("RNGTK_SCREENSHOT_DELAY");
    g_timeout_add(
        delay != nullptr
            ? static_cast<guint>(std::strtoul(delay, nullptr, 10))
            : std::max(kScreenshotDelayMs, lastResize + kSettleTimeMs),
        finish,
        surfaceView);
  }
}

} // namespace

void startDevelopmentAids(GtkWindow* window, GtkWidget* surfaceView) {
  if (g_getenv("RNGTK_ACCESSIBILITY_TREE") != nullptr) {
    accessibilityTree = std::make_unique<AccessibilityTree>();
  }
  if (g_getenv("RNGTK_SCREENSHOT_ON_SIGNAL") != nullptr) {
    if (g_getenv("RNGTK_SCREENSHOT") != nullptr) {
      g_unix_signal_add(SIGUSR1, saveScreenshotOnSignal, surfaceView);
    }
    g_unix_signal_add(SIGUSR2, saveAccessibilityTreeOnSignal, surfaceView);
    g_unix_signal_add(
        SIGTERM,
        [](gpointer data) -> gboolean {
          closeWindows(GTK_WIDGET(data));
          return G_SOURCE_REMOVE;
        },
        surfaceView);
  }
  whenFirstDrawn(surfaceView, [window, surfaceView] {
    scheduleAids(window, surfaceView);
  });
}

} // namespace rngtk
