/*
 * The cursors the apps show under the pointer (cursor.h): cursor-shape-v1's
 * shapes, and wl_pointer's set_cursor, which a protocol logger sees, as Weston
 * handles it, for a cursor drawn or hidden. Each counts, as Weston counts
 * set_cursor, only from a client with the pointer over its surface, with the
 * serial of the pointer's last enter.
 */

#include "cursor.h"

#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <wayland-server-core.h>

#include "cursor-shape-v1-server-protocol.h"

/* The protocol's shapes, by their value, with their CSS names, as GTK names
 * its cursors. */
static const char* const shape_names[] = {
    NULL,          "default",     "context-menu",  "help",
    "pointer",     "progress",    "wait",          "cell",
    "crosshair",   "text",        "vertical-text", "alias",
    "copy",        "move",        "no-drop",       "not-allowed",
    "grab",        "grabbing",    "e-resize",      "n-resize",
    "ne-resize",   "nw-resize",   "s-resize",      "se-resize",
    "sw-resize",   "w-resize",    "ew-resize",     "ns-resize",
    "nesw-resize", "nwse-resize", "col-resize",    "row-resize",
    "all-scroll",  "zoom-in",     "zoom-out",      "dnd-ask",
    "all-resize",
};

struct cursor_shapes {
  struct weston_seat* seat;
  struct wl_list clients;
};

/* The cursor a client last set, until it goes. */
struct client_cursor {
  struct wl_list link;
  struct wl_client* client;
  const char* name;
  struct wl_listener destroy_listener;
};

static void on_client_destroyed(struct wl_listener* listener, void* data) {
  struct client_cursor* cursor =
      wl_container_of(listener, cursor, destroy_listener);
  wl_list_remove(&cursor->link);
  free(cursor);
}

static struct client_cursor* find_cursor(
    struct cursor_shapes* shapes,
    struct wl_client* client) {
  struct client_cursor* cursor;
  wl_list_for_each(cursor, &shapes->clients, link) {
    if (cursor->client == client) {
      return cursor;
    }
  }
  return NULL;
}

/* Keeps `name` as the cursor `client` shows, if it set it with the pointer
 * over its surface, as of `serial`. */
static void set_cursor(
    struct cursor_shapes* shapes,
    struct wl_client* client,
    uint32_t serial,
    const char* name) {
  struct weston_pointer* pointer = weston_seat_get_pointer(shapes->seat);
  if (pointer == NULL || pointer->focus == NULL ||
      pointer->focus->surface->resource == NULL ||
      wl_resource_get_client(pointer->focus->surface->resource) != client ||
      pointer->focus_serial - serial > UINT32_MAX / 2) {
    return;
  }
  struct client_cursor* cursor = find_cursor(shapes, client);
  if (cursor == NULL) {
    cursor = calloc(1, sizeof(*cursor));
    if (cursor == NULL) {
      return;
    }
    cursor->client = client;
    cursor->destroy_listener.notify = on_client_destroyed;
    wl_client_add_destroy_listener(client, &cursor->destroy_listener);
    wl_list_insert(&shapes->clients, &cursor->link);
  }
  cursor->name = name;
}

static void destroy_resource(
    struct wl_client* client,
    struct wl_resource* resource) {
  wl_resource_destroy(resource);
}

/* A pointer's device, whose user data is the shapes; a tablet tool's has
 * none, as the seat has no tablet. */
static void set_shape(
    struct wl_client* client,
    struct wl_resource* resource,
    uint32_t serial,
    uint32_t shape) {
  if (shape == 0 || shape >= sizeof(shape_names) / sizeof(shape_names[0])) {
    wl_resource_post_error(
        resource,
        WP_CURSOR_SHAPE_DEVICE_V1_ERROR_INVALID_SHAPE,
        "no shape %u",
        shape);
    return;
  }
  struct cursor_shapes* shapes = wl_resource_get_user_data(resource);
  if (shapes != NULL) {
    set_cursor(shapes, client, serial, shape_names[shape]);
  }
}

static const struct wp_cursor_shape_device_v1_interface device_implementation =
    {
        .destroy = destroy_resource,
        .set_shape = set_shape,
};

static void create_device(
    struct wl_client* client,
    struct wl_resource* manager,
    uint32_t id,
    struct cursor_shapes* shapes) {
  struct wl_resource* device = wl_resource_create(
      client,
      &wp_cursor_shape_device_v1_interface,
      wl_resource_get_version(manager),
      id);
  if (device == NULL) {
    wl_client_post_no_memory(client);
    return;
  }
  wl_resource_set_implementation(device, &device_implementation, shapes, NULL);
}

static void get_pointer(
    struct wl_client* client,
    struct wl_resource* resource,
    uint32_t id,
    struct wl_resource* pointer) {
  create_device(client, resource, id, wl_resource_get_user_data(resource));
}

static void get_tablet_tool(
    struct wl_client* client,
    struct wl_resource* resource,
    uint32_t id,
    struct wl_resource* tablet_tool) {
  create_device(client, resource, id, NULL);
}

static const struct wp_cursor_shape_manager_v1_interface
    manager_implementation = {
        .destroy = destroy_resource,
        .get_pointer = get_pointer,
        .get_tablet_tool_v2 = get_tablet_tool,
};

static void bind_manager(
    struct wl_client* client,
    void* data,
    uint32_t version,
    uint32_t id) {
  struct wl_resource* manager = wl_resource_create(
      client, &wp_cursor_shape_manager_v1_interface, version, id);
  if (manager == NULL) {
    wl_client_post_no_memory(client);
    return;
  }
  wl_resource_set_implementation(manager, &manager_implementation, data, NULL);
}

/* wl_pointer's set_cursor, before Weston handles it: a surface for a cursor
 * the app draws, or none to hide it. */
static void on_request(
    void* data,
    enum wl_protocol_logger_type direction,
    const struct wl_protocol_logger_message* message) {
  if (direction != WL_PROTOCOL_LOGGER_REQUEST ||
      strcmp(wl_resource_get_class(message->resource), "wl_pointer") != 0 ||
      strcmp(message->message->name, "set_cursor") != 0) {
    return;
  }
  set_cursor(
      data,
      wl_resource_get_client(message->resource),
      message->arguments[0].u,
      message->arguments[1].o != NULL ? "custom" : "none");
}

struct cursor_shapes* cursor_shapes_create(
    struct weston_compositor* compositor,
    struct weston_seat* seat) {
  struct cursor_shapes* shapes = calloc(1, sizeof(*shapes));
  if (shapes == NULL) {
    return NULL;
  }
  shapes->seat = seat;
  wl_list_init(&shapes->clients);
  if (wl_global_create(
          compositor->wl_display,
          &wp_cursor_shape_manager_v1_interface,
          wp_cursor_shape_manager_v1_interface.version,
          shapes,
          bind_manager) == NULL ||
      wl_display_add_protocol_logger(
          compositor->wl_display, on_request, shapes) == NULL) {
    return NULL;
  }
  return shapes;
}

const char* cursor_under_pointer(
    struct cursor_shapes* shapes,
    struct wl_client* client) {
  struct weston_pointer* pointer = weston_seat_get_pointer(shapes->seat);
  if (pointer == NULL || pointer->focus == NULL ||
      pointer->focus->surface->resource == NULL ||
      wl_resource_get_client(pointer->focus->surface->resource) != client) {
    return NULL;
  }
  const struct client_cursor* cursor = find_cursor(shapes, client);
  return cursor != NULL ? cursor->name : NULL;
}
