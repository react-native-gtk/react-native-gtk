/*
 * Screenshots of the app's window, as Weston shows it, the way a desktop
 * takes a window's: its surfaces, and those of the app over it, such as a
 * dialog's or a menu's, drawn over nothing, so that what is transparent in
 * them, as the window's rounded corners, stays transparent.
 */

#pragma once

#include <libweston/libweston.h>

/* Saves the surfaces of `client` that show in `region`, a part of the screen,
 * as the compositor stacks them, but the cursor's, to the PNG `path`.
 * Returns why it could not, or NULL. */
const char* capture_window(
    struct weston_compositor* compositor,
    struct wl_client* client,
    struct weston_geometry region,
    const char* path);
