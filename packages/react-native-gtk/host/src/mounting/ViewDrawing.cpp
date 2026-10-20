#include "mounting/ViewDrawing.h"

#include <algorithm>
#include <ranges>

namespace rngtk {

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

GskRoundedRect viewPaddingBox(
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

void snapshotBoxShadows(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    bool inset,
    GtkSnapshot* snapshot) {
  const GskRoundedRect insetBox =
      inset ? viewPaddingBox(style, outline) : outline;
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
