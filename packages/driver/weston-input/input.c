/*
 * The driver's Weston module: a seat with a mouse, a keyboard and
 * a touchscreen, which a client drives with lines on the Unix socket
 * RNGTK_INPUT_SOCKET names, and answers each with "ok", or "error" and why
 * for one it does not know or cannot run. What it sends reaches the app as a
 * person's input does, over Wayland, through GDK and GTK's event controllers.
 * It also saves screenshots of the app's window (capture.c), and names the
 * cursor the app shows under the pointer (cursor.c).
 *
 * The app's window is the one that had the keyboard focus when the last
 * `focus` command answered, and dialogs and menus show over it.
 *
 *   move <x> <y>             moves the pointer there
 *   button <code> <0|1>      releases or presses a button (linux/input-event-codes.h)
 *   scroll <steps>           turns the wheel, down for positive steps
 *   key <code> <0|1>         releases or presses a key (linux/input-event-codes.h)
 *   touch down <x> <y>       puts a finger down there
 *   touch move <x> <y>       moves it there
 *   touch up                 lifts it
 *   resize <width> <height>  resizes the app's window to that size, its title
 *                            bar included, as dragging its edge does, within
 *                            its minimum and maximum sizes; not one that
 *                            fills the screen, as the kiosk shell shows
 *                            windows
 *   window                   answers with where the app's window is on the
 *                            screen, its title bar included and its shadow
 *                            left out (its window geometry):
 *                            "ok <x> <y> <width> <height>"
 *   screenshot <file>        saves the app's window to that PNG, its title bar
 *                            included and its shadow left out, with what of
 *                            the app shows over it, such as a dialog, a menu
 *                            or a tooltip, and transparent where they are,
 *                            without the pointer's cursor
 *   cursor                   answers with the cursor the app shows under the
 *                            pointer, which screenshots leave out: a CSS
 *                            cursor name, "none" or "custom" (cursor.h):
 *                            "ok <name>", or "ok" if the pointer is not over
 *                            the app, or it set none
 *   focus <pid>              answers once the keyboard focus is on a surface
 *                            of that process, or of one it started, with the
 *                            pid of the surface's: "ok <pid>"
 *   focus-moved              answers once the keyboard focus is on another
 *                            surface than the last `focus` or `focus-moved`
 *                            answered with, as when a dialog's window opens
 *                            or closes
 */

#define _GNU_SOURCE

#include <libweston/desktop.h>
#include <libweston/libweston.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/types.h>
#include <sys/un.h>
#include <unistd.h>
#include <wayland-server-core.h>
#include <weston.h>

#include "capture.h"
#include "cursor.h"

/* Exported by libweston, for backends, with no public header. */
void weston_seat_init(
    struct weston_seat* seat,
    struct weston_compositor* compositor,
    const char* name);
void weston_seat_init_pointer(struct weston_seat* seat);
int weston_seat_init_keyboard(struct weston_seat* seat, struct xkb_keymap* keymap);
void notify_axis(
    struct weston_seat* seat,
    const struct timespec* time,
    struct weston_pointer_axis_event* event);
void notify_axis_source(struct weston_seat* seat, uint32_t source);
void notify_button(
    struct weston_seat* seat,
    const struct timespec* time,
    int32_t button,
    enum wl_pointer_button_state state);
void notify_key(
    struct weston_seat* seat,
    const struct timespec* time,
    uint32_t key,
    enum wl_keyboard_key_state state,
    enum weston_key_state_update update_state);
void notify_motion_absolute(
    struct weston_seat* seat,
    const struct timespec* time,
    struct weston_coord_global pos);
void notify_pointer_frame(struct weston_seat* seat);
void weston_seat_init_touch(struct weston_seat* seat);
struct weston_touch_device* weston_touch_create_touch_device(
    struct weston_touch* touch,
    const char* syspath,
    void* backend_data,
    const struct weston_touch_device_ops* ops);
void notify_touch_normalized(
    struct weston_touch_device* device,
    const struct timespec* time,
    int touch_id,
    const struct weston_coord_global* pos,
    const struct weston_point2d_device_normalized* norm,
    int touch_type);
void notify_touch_frame(struct weston_touch_device* device);

/* One wheel step, as libinput reports a mouse's. */
static const double scroll_step = 15;

struct test_input {
  struct weston_seat seat;
  struct weston_touch_device* touch;
  struct cursor_shapes* cursor_shapes;
  struct wl_event_loop* loop;
  /* The one client, if any. The source holds a copy of the descriptor. */
  int client_fd;
  struct wl_event_source* client_source;
  /* Room for a command with a file's path. */
  char pending[4352];
  size_t pending_length;
  /* The app's window, once a `focus` command has answered, until it goes. */
  struct weston_surface* app_window;
  struct wl_listener app_window_destroy_listener;
  /* The process whose focus a `focus` command waits for, or 0. The commands
   * after it wait in `pending`. */
  pid_t focus_pid;
  /* The process whose surface has the focus, which answers a `focus`
   * command, or 0. */
  pid_t focused_pid;
  /* Whether a `focus-moved` command waits, and the surface that had the focus
   * when the last focus command answered, which may have gone since: only
   * compared. */
  bool waiting_focus_move;
  const struct weston_surface* focus_known;
  struct wl_listener keyboard_focus_listener;
  /* Why the last command was refused. */
  const char* refusal;
  /* What the last command answers with, after "ok", if anything. */
  char result[64];
};

static void now(struct timespec* time) {
  weston_compositor_get_time(time);
}

/* Sends the one finger's event of `type` (WL_TOUCH_DOWN, _UP, _MOTION). */
static void
touch(struct test_input* input, const struct timespec* time, int type, int x, int y) {
  struct weston_coord_global position;
  position.c = weston_coord(x, y);
  notify_touch_normalized(
      input->touch, time, 0, type == WL_TOUCH_UP ? NULL : &position, NULL, type);
  notify_touch_frame(input->touch);
}

/* The parent of process `pid`, or 0, from the end of /proc/<pid>/stat's
 * command name, which may hold spaces and parentheses. */
static pid_t parent_of(pid_t pid) {
  char path[64];
  char stat[512];
  snprintf(path, sizeof(path), "/proc/%d/stat", (int)pid);
  FILE* file = fopen(path, "r");
  if (file == NULL) {
    return 0;
  }
  size_t length = fread(stat, 1, sizeof(stat) - 1, file);
  fclose(file);
  stat[length] = '\0';
  const char* name_end = strrchr(stat, ')');
  int parent = 0;
  if (name_end == NULL || sscanf(name_end + 1, " %*c %d", &parent) != 1) {
    return 0;
  }
  return (pid_t)parent;
}

static void on_app_window_destroyed(struct wl_listener* listener, void* data) {
  struct test_input* input =
      wl_container_of(listener, input, app_window_destroy_listener);
  wl_list_remove(&listener->link);
  input->app_window = NULL;
}

/* Makes `window` the app's window. */
static void set_app_window(struct test_input* input, struct weston_surface* window) {
  if (input->app_window != NULL) {
    wl_list_remove(&input->app_window_destroy_listener.link);
  }
  input->app_window = window;
  if (window != NULL) {
    input->app_window_destroy_listener.notify = on_app_window_destroyed;
    wl_signal_add(&window->destroy_signal, &input->app_window_destroy_listener);
  }
}

/* Whether the keyboard focus is on a surface of process `pid`, or of one it
 * started, such as the app a D-Bus session starts. If so, keeps the
 * surface's process in `focused_pid`, and the surface as the app's window. */
static bool has_focus(struct test_input* input, pid_t pid) {
  struct weston_keyboard* keyboard = input->seat.keyboard_state;
  if (keyboard->focus == NULL || keyboard->focus->resource == NULL) {
    return false;
  }
  pid_t client;
  wl_client_get_credentials(
      wl_resource_get_client(keyboard->focus->resource), &client, NULL, NULL);
  for (pid_t process = client; process > 1; process = parent_of(process)) {
    if (process == pid) {
      input->focused_pid = client;
      input->focus_known = keyboard->focus;
      set_app_window(input, keyboard->focus);
      return true;
    }
  }
  return false;
}

/* Clamps `size` between `min` and `max`, either 0 for no bound. */
static int32_t clamp_size(int32_t size, int32_t min, int32_t max) {
  if (max > 0 && size > max) {
    size = max;
  }
  return size < min ? min : size;
}

/* The app's window, as the desktop knows it, into `window`. Returns why
 * there is none, or NULL. */
static const char* app_window(
    struct test_input* input,
    struct weston_desktop_surface** window) {
  if (input->app_window == NULL ||
      !weston_surface_is_desktop_surface(input->app_window)) {
    return "the app has no window";
  }
  *window = weston_surface_get_desktop_surface(input->app_window);
  return NULL;
}

/* Resizes the app's window, as the desktop shell does while its edge is
 * dragged: a configure of that size, within the sizes the window allows,
 * which the window draws at. Returns why it could not, or NULL. */
static const char* resize(struct test_input* input, int width, int height) {
  struct weston_desktop_surface* window;
  const char* refusal = app_window(input, &window);
  if (refusal != NULL) {
    return refusal;
  }
  if (weston_desktop_surface_get_fullscreen(window) ||
      weston_desktop_surface_get_maximized(window)) {
    return "the window fills the screen, as the kiosk shell shows it";
  }
  const struct weston_size min = weston_desktop_surface_get_min_size(window);
  const struct weston_size max = weston_desktop_surface_get_max_size(window);
  weston_desktop_surface_set_size(
      window,
      clamp_size(width, min.width, max.width),
      clamp_size(height, min.height, max.height));
  return NULL;
}

/* Where the app's window is on the screen, its window geometry, into
 * `region`. Returns why it could not, or NULL. */
static const char* window_region(struct test_input* input, struct weston_geometry* region) {
  struct weston_desktop_surface* window;
  const char* refusal = app_window(input, &window);
  if (refusal != NULL) {
    return refusal;
  }
  struct weston_view* view;
  wl_list_for_each(view, &input->app_window->views, surface_link) {
    if (weston_view_is_mapped(view)) {
      const struct weston_coord_global origin =
          weston_view_get_pos_offset_global(view);
      const struct weston_geometry geometry =
          weston_desktop_surface_get_geometry(window);
      *region = (struct weston_geometry){
          .x = (int32_t)origin.c.x + geometry.x,
          .y = (int32_t)origin.c.y + geometry.y,
          .width = geometry.width,
          .height = geometry.height,
      };
      return NULL;
    }
  }
  return "the app's window does not show";
}

/* What running a command did. */
enum command_result {
  COMMAND_DONE,
  /* A `focus` or `focus-moved` command, which answers later. */
  COMMAND_WAITS,
  /* A command it does not know, or could not run, with why in `refusal`. */
  COMMAND_REFUSED,
};

/* Runs the command on `line`. */
static enum command_result run_command(struct test_input* input, const char* line) {
  struct weston_seat* seat = &input->seat;
  struct timespec time;
  int x;
  int y;
  now(&time);
  if (sscanf(line, "move %d %d", &x, &y) == 2) {
    struct weston_coord_global position;
    position.c = weston_coord(x, y);
    notify_motion_absolute(seat, &time, position);
    notify_pointer_frame(seat);
  } else if (sscanf(line, "button %d %d", &x, &y) == 2) {
    notify_button(
        seat,
        &time,
        x,
        y != 0 ? WL_POINTER_BUTTON_STATE_PRESSED
               : WL_POINTER_BUTTON_STATE_RELEASED);
    notify_pointer_frame(seat);
  } else if (sscanf(line, "scroll %d", &x) == 1) {
    struct weston_pointer_axis_event event = {
        .axis = WL_POINTER_AXIS_VERTICAL_SCROLL,
        .value = x * scroll_step,
        .has_discrete = true,
        .discrete = x * 120,
    };
    notify_axis_source(seat, WL_POINTER_AXIS_SOURCE_WHEEL);
    notify_axis(seat, &time, &event);
    notify_pointer_frame(seat);
  } else if (sscanf(line, "key %d %d", &x, &y) == 2) {
    notify_key(
        seat,
        &time,
        x,
        y != 0 ? WL_KEYBOARD_KEY_STATE_PRESSED
               : WL_KEYBOARD_KEY_STATE_RELEASED,
        STATE_UPDATE_AUTOMATIC);
  } else if (sscanf(line, "touch down %d %d", &x, &y) == 2) {
    touch(input, &time, WL_TOUCH_DOWN, x, y);
  } else if (sscanf(line, "touch move %d %d", &x, &y) == 2) {
    touch(input, &time, WL_TOUCH_MOTION, x, y);
  } else if (strcmp(line, "touch up") == 0) {
    touch(input, &time, WL_TOUCH_UP, 0, 0);
  } else if (strcmp(line, "window") == 0) {
    struct weston_geometry region;
    input->refusal = window_region(input, &region);
    if (input->refusal != NULL) {
      return COMMAND_REFUSED;
    }
    snprintf(
        input->result,
        sizeof(input->result),
        "%d %d %d %d",
        region.x,
        region.y,
        region.width,
        region.height);
  } else if (strncmp(line, "screenshot ", strlen("screenshot ")) == 0) {
    struct weston_geometry region;
    input->refusal = window_region(input, &region);
    if (input->refusal == NULL) {
      input->refusal = capture_window(
          seat->compositor,
          wl_resource_get_client(input->app_window->resource),
          region,
          line + strlen("screenshot "));
    }
    if (input->refusal != NULL) {
      return COMMAND_REFUSED;
    }
  } else if (strcmp(line, "cursor") == 0) {
    if (input->app_window == NULL) {
      input->refusal = "the app has no window";
      return COMMAND_REFUSED;
    }
    const char* name = cursor_under_pointer(
        input->cursor_shapes, wl_resource_get_client(input->app_window->resource));
    snprintf(input->result, sizeof(input->result), "%s", name != NULL ? name : "");
  } else if (sscanf(line, "resize %d %d", &x, &y) == 2) {
    input->refusal = resize(input, x, y);
    if (input->refusal != NULL) {
      return COMMAND_REFUSED;
    }
  } else if (strcmp(line, "focus-moved") == 0) {
    const struct weston_surface* focus = seat->keyboard_state->focus;
    if (focus == NULL || focus == input->focus_known) {
      input->waiting_focus_move = true;
      return COMMAND_WAITS;
    }
    input->focus_known = focus;
  } else if (sscanf(line, "focus %d", &x) == 1) {
    if (!has_focus(input, x)) {
      input->focus_pid = x;
      return COMMAND_WAITS;
    }
  } else {
    input->refusal = "there is no such command";
    return COMMAND_REFUSED;
  }
  return COMMAND_DONE;
}

static void close_client(struct test_input* input) {
  if (input->client_source != NULL) {
    wl_event_source_remove(input->client_source);
    close(input->client_fd);
    input->client_source = NULL;
  }
}

/* Answers the command that ran, or "error" and why for one it refused. */
static void answer(struct test_input* input, bool done) {
  char line[512];
  int length =
      !done ? snprintf(line, sizeof(line), "error %s\n", input->refusal)
      : input->focused_pid != 0
          ? snprintf(line, sizeof(line), "ok %d\n", (int)input->focused_pid)
      : input->result[0] != '\0'
          ? snprintf(line, sizeof(line), "ok %s\n", input->result)
          : snprintf(line, sizeof(line), "ok\n");
  input->focused_pid = 0;
  input->result[0] = '\0';
  if (length >= (int)sizeof(line)) {
    length = sizeof(line) - 1;
    line[length - 1] = '\n';
  }
  if (write(input->client_fd, line, (size_t)length) != length) {
    weston_log("rngtk-test-input: could not answer\n");
  }
}

/* Runs the complete lines in `pending`, up to a command that waits. */
static void run_pending(struct test_input* input) {
  char* line = input->pending;
  char* end;
  while (input->focus_pid == 0 && !input->waiting_focus_move &&
         (end = strchr(line, '\n')) != NULL) {
    *end = '\0';
    const enum command_result result = run_command(input, line);
    if (result != COMMAND_WAITS) {
      answer(input, result == COMMAND_DONE);
    }
    line = end + 1;
  }
  input->pending_length = strlen(line);
  memmove(input->pending, line, input->pending_length + 1);
}

static int on_client_data(int fd, uint32_t mask, void* data) {
  struct test_input* input = data;
  size_t space = sizeof(input->pending) - input->pending_length - 1;
  ssize_t count = read(fd, input->pending + input->pending_length, space);
  if (count <= 0) {
    close_client(input);
    return 0;
  }
  input->pending_length += (size_t)count;
  input->pending[input->pending_length] = '\0';
  run_pending(input);
  return 1;
}

static void on_keyboard_focus(struct wl_listener* listener, void* data) {
  struct test_input* input =
      wl_container_of(listener, input, keyboard_focus_listener);
  if (input->client_source == NULL) {
    return;
  }
  const struct weston_surface* focus = input->seat.keyboard_state->focus;
  if (input->focus_pid != 0 && has_focus(input, input->focus_pid)) {
    input->focus_pid = 0;
  } else if (
      input->waiting_focus_move && focus != NULL &&
      focus != input->focus_known) {
    input->waiting_focus_move = false;
    input->focus_known = focus;
  } else {
    return;
  }
  answer(input, true);
  run_pending(input);
}

static int on_client_connected(int fd, uint32_t mask, void* data) {
  struct test_input* input = data;
  int client = accept4(fd, NULL, NULL, SOCK_CLOEXEC);
  if (client >= 0) {
    close_client(input);
    input->pending_length = 0;
    input->focus_pid = 0;
    input->waiting_focus_move = false;
    set_app_window(input, NULL);
    input->client_fd = client;
    input->client_source = wl_event_loop_add_fd(
        input->loop, client, WL_EVENT_READABLE, on_client_data, input);
  }
  return 1;
}

WL_EXPORT int
wet_module_init(struct weston_compositor* compositor, int* argc, char* argv[]) {
  const char* path = getenv("RNGTK_INPUT_SOCKET");
  struct sockaddr_un address = {.sun_family = AF_UNIX};
  if (path == NULL || strlen(path) >= sizeof(address.sun_path)) {
    weston_log("rngtk-test-input: RNGTK_INPUT_SOCKET is not a socket path\n");
    return -1;
  }
  strcpy(address.sun_path, path);

  struct test_input* input = calloc(1, sizeof(*input));
  if (input == NULL) {
    return -1;
  }
  input->loop = wl_display_get_event_loop(compositor->wl_display);
  weston_seat_init(&input->seat, compositor, "rngtk-test-seat");
  weston_seat_init_pointer(&input->seat);
  if (weston_seat_init_keyboard(&input->seat, NULL) < 0) {
    return -1;
  }
  input->keyboard_focus_listener.notify = on_keyboard_focus;
  wl_signal_add(
      &input->seat.keyboard_state->focus_signal,
      &input->keyboard_focus_listener);
  weston_seat_init_touch(&input->seat);
  input->touch = weston_touch_create_touch_device(
      input->seat.touch_state, "rngtk-test-touch", NULL, NULL);
  if (input->touch == NULL) {
    return -1;
  }
  input->cursor_shapes = cursor_shapes_create(compositor, &input->seat);
  if (input->cursor_shapes == NULL) {
    return -1;
  }

  int fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0);
  if (fd < 0 || bind(fd, (struct sockaddr*)&address, sizeof(address)) < 0 ||
      listen(fd, 8) < 0) {
    weston_log("rngtk-test-input: could not listen on %s\n", path);
    return -1;
  }
  wl_event_loop_add_fd(
      input->loop, fd, WL_EVENT_READABLE, on_client_connected, input);
  return 0;
}
