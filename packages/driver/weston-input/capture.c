/*
 * Screenshots of the app's window (capture.h): the buffers its surfaces show,
 * which the app shares with Weston, composited with pixman, as Weston's own
 * renderer does, onto a transparent image of the window's size.
 */

#include "capture.h"

#include <pixman.h>
#include <png.h>
#include <stdint.h>
#include <stdlib.h>
#include <wayland-server-core.h>
#include <wayland-server-protocol.h>

/* Draws `view`, whose surface has a buffer, onto `image`, which is `region`
 * of the screen. Returns why it could not, or NULL. */
static const char* draw_view(
    struct weston_view* view,
    pixman_image_t* image,
    struct weston_geometry region) {
  struct weston_surface* surface = view->surface;
  struct weston_buffer* buffer = surface->buffer_ref.buffer;
  const struct weston_buffer_viewport* viewport = &surface->buffer_viewport;

  /* Where the surface is, which only moves, as it does at scale 1. */
  const struct weston_coord_global origin =
      weston_coord_surface_to_global(view, weston_coord_surface(0, 0, surface));
  const struct weston_coord_global end = weston_coord_surface_to_global(
      view, weston_coord_surface(surface->width, surface->height, surface));
  if (end.c.x - origin.c.x != surface->width ||
      end.c.y - origin.c.y != surface->height) {
    return "a surface of the app is scaled or turned on the screen";
  }

  pixman_image_t* source = NULL;
  struct wl_shm_buffer* shm = NULL;
  if (buffer->type == WESTON_BUFFER_SOLID) {
    /* A single pixel, which wp_viewporter stretches over the surface. Its
     * color is premultiplied, as pixman takes it. */
    const pixman_color_t color = {
        .red = (uint16_t)(buffer->solid.r * 0xffff),
        .green = (uint16_t)(buffer->solid.g * 0xffff),
        .blue = (uint16_t)(buffer->solid.b * 0xffff),
        .alpha = (uint16_t)(buffer->solid.a * 0xffff),
    };
    source = pixman_image_create_solid_fill(&color);
  } else if (buffer->type == WESTON_BUFFER_SHM) {
    /* The pixman renderer, the one the driver runs Weston with, reads the
     * buffer as it is, so it keeps it from the app until the next. */
    if (buffer->shm_buffer == NULL) {
      return "the app destroyed a surface's buffer as it showed";
    }
    /* Shown as it is, as when a viewport's destination is the buffer's
     * size, as GTK gives it. */
    if (viewport->buffer.transform != WL_OUTPUT_TRANSFORM_NORMAL ||
        viewport->buffer.scale != 1 ||
        viewport->buffer.src_width != wl_fixed_from_int(-1) ||
        buffer->width != surface->width || buffer->height != surface->height) {
      return "a surface of the app is scaled, cropped or turned";
    }
    shm = buffer->shm_buffer;
    pixman_format_code_t format;
    switch (wl_shm_buffer_get_format(shm)) {
      case WL_SHM_FORMAT_ARGB8888:
        format = PIXMAN_a8r8g8b8;
        break;
      case WL_SHM_FORMAT_XRGB8888:
        format = PIXMAN_x8r8g8b8;
        break;
      default:
        return "a surface of the app has a format other than ARGB8888 and "
               "XRGB8888";
    }
    wl_shm_buffer_begin_access(shm);
    source = pixman_image_create_bits(
        format,
        buffer->width,
        buffer->height,
        wl_shm_buffer_get_data(shm),
        wl_shm_buffer_get_stride(shm));
  } else {
    return "a surface of the app is not in shared memory";
  }

  /* As translucent as the compositor shows it. */
  pixman_image_t* mask = NULL;
  if (view->alpha < 1) {
    const pixman_color_t alpha = {.alpha = (uint16_t)(view->alpha * 0xffff)};
    mask = pixman_image_create_solid_fill(&alpha);
  }
  pixman_image_composite32(
      PIXMAN_OP_OVER,
      source,
      mask,
      image,
      0,
      0,
      0,
      0,
      (int32_t)origin.c.x - region.x,
      (int32_t)origin.c.y - region.y,
      surface->width,
      surface->height);
  if (mask != NULL) {
    pixman_image_unref(mask);
  }
  pixman_image_unref(source);
  if (shm != NULL) {
    wl_shm_buffer_end_access(shm);
  }
  return NULL;
}

/* Saves `image`, premultiplied ARGB, as the PNG `path`. Returns why it could
 * not, or NULL. */
static const char* save(pixman_image_t* image, const char* path) {
  const int width = pixman_image_get_width(image);
  const int height = pixman_image_get_height(image);
  const uint32_t* pixels = pixman_image_get_data(image);
  uint8_t* rgba = malloc((size_t)width * (size_t)height * 4);
  if (rgba == NULL) {
    return "there is no memory for the screenshot";
  }
  for (size_t i = 0; i < (size_t)width * (size_t)height; i++) {
    const uint32_t pixel = pixels[i];
    const uint32_t alpha = pixel >> 24;
    uint8_t* out = rgba + i * 4;
    for (int channel = 0; channel < 3; channel++) {
      const uint32_t value = (pixel >> (16 - channel * 8)) & 0xff;
      out[channel] =
          alpha == 0 ? 0 : (uint8_t)((value * 255 + alpha / 2) / alpha);
    }
    out[3] = (uint8_t)alpha;
  }
  png_image png = {
      .version = PNG_IMAGE_VERSION,
      .width = (png_uint_32)width,
      .height = (png_uint_32)height,
      .format = PNG_FORMAT_RGBA,
  };
  const bool saved = png_image_write_to_file(&png, path, 0, rgba, 0, NULL) != 0;
  png_image_free(&png);
  free(rgba);
  return saved ? NULL : "the screenshot could not be written";
}

const char* capture_window(
    struct weston_compositor* compositor,
    struct wl_client* client,
    struct weston_geometry region,
    const char* path) {
  pixman_image_t* image = pixman_image_create_bits(
      PIXMAN_a8r8g8b8, region.width, region.height, NULL, 0);
  if (image == NULL) {
    return "there is no memory for the screenshot";
  }
  const char* error = NULL;
  /* The views as the last repaint stacked them, top first, drawn bottom
   * first. */
  struct weston_view* view;
  wl_list_for_each_reverse(view, &compositor->view_list, link) {
    struct weston_surface* surface = view->surface;
    if (view->layer_link.layer == &compositor->cursor_layer ||
        surface->resource == NULL ||
        wl_resource_get_client(surface->resource) != client ||
        surface->buffer_ref.buffer == NULL || !weston_view_is_mapped(view)) {
      continue;
    }
    error = draw_view(view, image, region);
    if (error != NULL) {
      break;
    }
  }
  if (error == NULL) {
    error = save(image, path);
  }
  pixman_image_unref(image);
  return error;
}
