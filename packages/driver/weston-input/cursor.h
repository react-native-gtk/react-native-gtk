/*
 * The cursor each app shows under the pointer, by its name, which screenshots
 * leave out: Weston has no cursor-shape-v1, so the module offers it, as Mutter
 * does, and keeps the shape each app last set on the pointer, which GTK sets
 * for a named cursor, instead of drawing it. It draws no cursor: none shows on
 * the headless screen.
 */

#pragma once

#include <libweston/libweston.h>

struct cursor_shapes;

/* Offers cursor-shape-v1 to the compositor's clients, and keeps the cursors
 * they set on `seat`'s pointer. Returns NULL if it could not. */
struct cursor_shapes* cursor_shapes_create(
    struct weston_compositor* compositor,
    struct weston_seat* seat);

/* The cursor `client` shows under the pointer: a CSS cursor name, as GTK's
 * are, "none" if it hides it, or "custom" for one it draws. NULL if the pointer
 * is not over a surface of `client`, or it has set none. */
const char* cursor_under_pointer(
    struct cursor_shapes* shapes,
    struct wl_client* client);
