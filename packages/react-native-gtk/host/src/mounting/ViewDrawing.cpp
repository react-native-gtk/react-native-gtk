#include "mounting/ViewDrawing.h"

#include <algorithm>
#include <ranges>

namespace rngtk {

namespace {

// The outline minus the border: what CSS calls the padding box.
GskRoundedRect paddingBox(
    const ViewStyle& style,
    const GskRoundedRect& outline) {
  GskRoundedRect box = outline;
  gsk_rounded_rect_shrink(
      &box,
      style.borderWidths[0],
      style.borderWidths[1],
      style.borderWidths[2],
      style.borderWidths[3]);
  return box;
}

// Where an image of `naturalSize` goes in `box`, as `resizeMode` says.
graphene_rect_t imageRect(
    facebook::react::ImageResizeMode resizeMode,
    const graphene_rect_t& box,
    graphene_size_t naturalSize) {
  using facebook::react::ImageResizeMode;
  const float widthRatio = box.size.width / naturalSize.width;
  const float heightRatio = box.size.height / naturalSize.height;
  float scale = 1;
  switch (resizeMode) {
    case ImageResizeMode::Stretch:
      return box;
    case ImageResizeMode::Repeat:
    case ImageResizeMode::None:
      return {box.origin, naturalSize};
    case ImageResizeMode::Contain:
      scale = std::min(widthRatio, heightRatio);
      break;
    case ImageResizeMode::Center:
      // Contained, but never enlarged.
      scale = std::min({widthRatio, heightRatio, 1.0F});
      break;
    case ImageResizeMode::Cover:
      scale = std::max(widthRatio, heightRatio);
      break;
  }
  const graphene_size_t size{
      naturalSize.width * scale, naturalSize.height * scale};
  return {
      {box.origin.x + (box.size.width - size.width) / 2,
       box.origin.y + (box.size.height - size.height) / 2},
      size};
}

} // namespace

GskRoundedRect viewOutline(
    const ViewStyle& style,
    const graphene_rect_t& bounds) {
  GskRoundedRect outline;
  gsk_rounded_rect_init(
      &outline,
      &bounds,
      &style.cornerRadii[0],
      &style.cornerRadii[1],
      &style.cornerRadii[2],
      &style.cornerRadii[3]);
  gsk_rounded_rect_normalize(&outline);
  return outline;
}

void snapshotBoxShadows(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    bool inset,
    GtkSnapshot* snapshot) {
  const GskRoundedRect insetBox = inset ? paddingBox(style, outline) : outline;
  for (const auto& shadow : std::views::reverse(style.shadows)) {
    if (shadow.inset != inset) {
      continue;
    }
    if (inset) {
      gtk_snapshot_append_inset_shadow(
          snapshot,
          &insetBox,
          &shadow.color,
          shadow.offset.x,
          shadow.offset.y,
          shadow.spreadDistance,
          shadow.blurRadius);
    } else {
      gtk_snapshot_append_outset_shadow(
          snapshot,
          &outline,
          &shadow.color,
          shadow.offset.x,
          shadow.offset.y,
          shadow.spreadDistance,
          shadow.blurRadius);
    }
  }
}

void snapshotBackground(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot) {
  if (style.backgroundColor.alpha <= 0) {
    return;
  }
  const bool rounded = !gsk_rounded_rect_is_rectilinear(&outline);
  if (rounded) {
    gtk_snapshot_push_rounded_clip(snapshot, &outline);
  }
  gtk_snapshot_append_color(snapshot, &style.backgroundColor, &outline.bounds);
  if (rounded) {
    gtk_snapshot_pop(snapshot);
  }
}

void snapshotImage(
    const ViewImage& image,
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot) {
  if (image.texture == nullptr) {
    return;
  }
  const auto& insets = image.insets;
  const auto& bounds = outline.bounds;
  graphene_rect_t box;
  graphene_rect_init(
      &box,
      bounds.origin.x + static_cast<float>(insets.left),
      bounds.origin.y + static_cast<float>(insets.top),
      bounds.size.width - static_cast<float>(insets.left + insets.right),
      bounds.size.height - static_cast<float>(insets.top + insets.bottom));
  const int pixelWidth = gdk_texture_get_width(image.texture);
  const int pixelHeight = gdk_texture_get_height(image.texture);
  if (box.size.width <= 0 || box.size.height <= 0 || pixelWidth == 0 ||
      pixelHeight == 0) {
    return;
  }
  const graphene_rect_t rect = imageRect(
      image.resizeMode,
      box,
      {static_cast<float>(pixelWidth) / image.scale,
       static_cast<float>(pixelHeight) / image.scale});
  // Trilinear filtering keeps detail when the image is drawn smaller.
  const GskScalingFilter filter = rect.size.width < pixelWidth
      ? GSK_SCALING_FILTER_TRILINEAR
      : GSK_SCALING_FILTER_LINEAR;

  // Inside the border's rounded corners, as CSS clips images, and inside
  // the content box.
  const GskRoundedRect clip = paddingBox(style, outline);
  gtk_snapshot_push_rounded_clip(snapshot, &clip);
  gtk_snapshot_push_clip(snapshot, &box);
  if (image.blurRadius > 0) {
    gtk_snapshot_push_blur(snapshot, image.blurRadius);
  }
  if (image.resizeMode == facebook::react::ImageResizeMode::Repeat) {
    gtk_snapshot_push_repeat(snapshot, &box, &rect);
  }
  if (image.tintColor) {
    // The image's alpha masks the color.
    gtk_snapshot_push_mask(snapshot, GSK_MASK_MODE_ALPHA);
    gtk_snapshot_append_scaled_texture(snapshot, image.texture, filter, &rect);
    gtk_snapshot_pop(snapshot);
    gtk_snapshot_append_color(snapshot, &*image.tintColor, &rect);
    gtk_snapshot_pop(snapshot);
  } else {
    gtk_snapshot_append_scaled_texture(snapshot, image.texture, filter, &rect);
  }
  if (image.resizeMode == facebook::react::ImageResizeMode::Repeat) {
    gtk_snapshot_pop(snapshot);
  }
  if (image.blurRadius > 0) {
    gtk_snapshot_pop(snapshot);
  }
  gtk_snapshot_pop(snapshot);
  gtk_snapshot_pop(snapshot);
}

void snapshotText(const ViewText& text, GtkSnapshot* snapshot) {
  if (text.layout == nullptr) {
    return;
  }
  if (text.clip) {
    gtk_snapshot_push_clip(snapshot, &*text.clip);
  }
  gtk_snapshot_save(snapshot);
  gtk_snapshot_translate(snapshot, &text.origin);
  // Every run sets its own color; this is only a fallback.
  constexpr GdkRGBA kBlack{.red = 0, .green = 0, .blue = 0, .alpha = 1};
  gtk_snapshot_append_layout(snapshot, text.layout, &kBlack);
  gtk_snapshot_restore(snapshot);
  if (text.clip) {
    gtk_snapshot_pop(snapshot);
  }
}

void snapshotBorder(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot) {
  if (std::ranges::any_of(
          style.borderWidths, [](float width) { return width > 0; })) {
    gtk_snapshot_append_border(
        snapshot,
        &outline,
        style.borderWidths.data(),
        style.borderColors.data());
  }
}

} // namespace rngtk
