/*
 * A Weston module for the screenshot tests: a seat with a mouse, a keyboard and
 * a touchscreen, which a client drives with lines on the Unix socket
 * RNGTK_INPUT_SOCKET names, and answers each with "ok". What it sends reaches
 * the app as a person's input does, over Wayland, through GDK and GTK's event
 * controllers.
 *
 *   move <x> <y>             moves the pointer there
 *   button <code> <0|1>      releases or presses a button (linux/input-event-codes.h)
 *   scroll <steps>           turns the wheel, down for positive steps
 *   key <code> <0|1>         releases or presses a key (linux/input-event-codes.h)
 *   touch down <x> <y>       puts a finger down there
 *   touch move <x> <y>       moves it there
 *   touch up                 lifts it
 */

#define _GNU_SOURCE

#include <libweston/libweston.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
#include <wayland-server-core.h>
#include <weston.h>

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
  struct wl_event_loop* loop;
  /* The one client, if any. The source holds a copy of the descriptor. */
  int client_fd;
  struct wl_event_source* client_source;
  char pending[256];
  size_t pending_length;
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

static void run_command(struct test_input* input, const char* line) {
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
  } else {
    weston_log("rngtk-test-input: unknown command: %s\n", line);
  }
}

static void close_client(struct test_input* input) {
  if (input->client_source != NULL) {
    wl_event_source_remove(input->client_source);
    close(input->client_fd);
    input->client_source = NULL;
  }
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
  char* line = input->pending;
  char* end;
  while ((end = strchr(line, '\n')) != NULL) {
    *end = '\0';
    run_command(input, line);
    if (write(fd, "ok\n", 3) != 3) {
      weston_log("rngtk-test-input: could not answer\n");
    }
    line = end + 1;
  }
  input->pending_length = strlen(line);
  memmove(input->pending, line, input->pending_length + 1);
  return 1;
}

static int on_client_connected(int fd, uint32_t mask, void* data) {
  struct test_input* input = data;
  int client = accept4(fd, NULL, NULL, SOCK_CLOEXEC);
  if (client >= 0) {
    close_client(input);
    input->pending_length = 0;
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
  weston_seat_init_touch(&input->seat);
  input->touch = weston_touch_create_touch_device(
      input->seat.touch_state, "rngtk-test-touch", NULL, NULL);
  if (input->touch == NULL) {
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
