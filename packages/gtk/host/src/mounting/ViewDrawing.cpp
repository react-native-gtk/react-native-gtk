#include "mounting/ViewDrawing.h"

#include <algorithm>
#include <ranges>

namespace rngtk {

namespace {

// GTK's and graphene's types have no operator==, so these compare them, with
// their own equality functions where they have one.
bool same(const GdkRGBA& a, const GdkRGBA& b) {
  return gdk_rgba_equal(&a, &b);
}

bool same(const graphene_point_t& a, const graphene_point_t& b) {
  return graphene_point_equal(&a, &b);
}

bool same(const graphene_size_t& a, const graphene_size_t& b) {
  return graphene_size_equal(&a, &b);
}

bool same(const GskColorStop& a, const GskColorStop& b) {
  return a.offset == b.offset && same(a.color, b.color);
}

bool same(const GskShadow& a, const GskShadow& b) {
  return same(a.color, b.color) && a.dx == b.dx && a.dy == b.dy &&
      a.radius == b.radius;
}

bool same(const ViewShadow& a, const ViewShadow& b) {
  return same(a.color, b.color) && same(a.offset, b.offset) &&
      a.blurRadius == b.blurRadius && a.spreadDistance == b.spreadDistance &&
      a.inset == b.inset;
}

bool same(const ViewOutline& a, const ViewOutline& b) {
  return a.width == b.width && a.offset == b.offset && same(a.color, b.color) &&
      a.style == b.style;
}

bool same(const ViewGradient& a, const ViewGradient& b);

bool same(const ViewFilter& a, const ViewFilter& b) {
  if (a.kind != b.kind) {
    return false;
  }
  switch (a.kind) {
    case ViewFilter::Kind::Blur:
      return a.blurRadius == b.blurRadius;
    case ViewFilter::Kind::ColorMatrix:
      return graphene_matrix_equal(&a.colorMatrix, &b.colorMatrix) &&
          graphene_vec4_equal(&a.colorOffset, &b.colorOffset);
    case ViewFilter::Kind::DropShadow:
      return same(a.shadow, b.shadow);
  }
  return false;
}

template <typename T, std::size_t N>
bool same(const std::array<T, N>& a, const std::array<T, N>& b) {
  return std::ranges::equal(
      a, b, [](const T& x, const T& y) { return same(x, y); });
}

template <typename T>
bool same(const std::vector<T>& a, const std::vector<T>& b) {
  return std::ranges::equal(
      a, b, [](const T& x, const T& y) { return same(x, y); });
}

bool same(const ViewGradient& a, const ViewGradient& b) {
  return a.radial == b.radial && same(a.from, b.from) && same(a.to, b.to) &&
      same(a.radii, b.radii) && same(a.stops, b.stops);
}

} // namespace

bool operator==(const ViewStyle& a, const ViewStyle& b) {
  return same(a.backgroundColor, b.backgroundColor) &&
      same(a.gradients, b.gradients) && same(a.cornerRadii, b.cornerRadii) &&
      a.borderWidths == b.borderWidths &&
      same(a.borderColors, b.borderColors) &&
      a.borderStyles == b.borderStyles && same(a.outline, b.outline) &&
      same(a.shadows, b.shadows) && a.clipsChildren == b.clipsChildren &&
      a.backfaceVisible == b.backfaceVisible && same(a.filters, b.filters);
}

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
  if (style.backgroundColor.alpha <= 0 && style.gradients.empty()) {
    return;
  }
  const bool rounded = !gsk_rounded_rect_is_rectilinear(&outline);
  if (rounded) {
    gtk_snapshot_push_rounded_clip(snapshot, &outline);
  }
  gtk_snapshot_append_color(snapshot, &style.backgroundColor, &outline.bounds);
  for (auto gradient = style.gradients.rbegin();
       gradient != style.gradients.rend();
       ++gradient) {
    if (gradient->radial) {
      gtk_snapshot_append_radial_gradient(
          snapshot,
          &outline.bounds,
          &gradient->from,
          gradient->radii.width,
          gradient->radii.height,
          0,
          1,
          gradient->stops.data(),
          gradient->stops.size());
    } else {
      gtk_snapshot_append_linear_gradient(
          snapshot,
          &outline.bounds,
          &gradient->from,
          &gradient->to,
          gradient->stops.data(),
          gradient->stops.size());
    }
  }
  if (rounded) {
    gtk_snapshot_pop(snapshot);
  }
}

namespace {

// Strokes `path` in `lineStyle`, with CSS's usual dots and dashes.
void strokePath(
    GskPath* path,
    float width,
    const GdkRGBA& color,
    LineStyle lineStyle,
    GtkSnapshot* snapshot) {
  GskStroke* stroke = gsk_stroke_new(width);
  if (lineStyle == LineStyle::Dotted) {
    const std::array<float, 2> dash{0, 2 * width};
    gsk_stroke_set_dash(stroke, dash.data(), dash.size());
    gsk_stroke_set_line_cap(stroke, GSK_LINE_CAP_ROUND);
  } else if (lineStyle == LineStyle::Dashed) {
    const std::array<float, 2> dash{2 * width, width};
    gsk_stroke_set_dash(stroke, dash.data(), dash.size());
  }
  gtk_snapshot_append_stroke(snapshot, path, stroke, &color);
  gsk_stroke_free(stroke);
}

// Strokes a rounded rectangle whose line's outer edge is `box`.
void strokeBox(
    const GskRoundedRect& box,
    float width,
    const GdkRGBA& color,
    LineStyle lineStyle,
    GtkSnapshot* snapshot) {
  GskRoundedRect center = box;
  gsk_rounded_rect_shrink(&center, width / 2, width / 2, width / 2, width / 2);
  GskPathBuilder* builder = gsk_path_builder_new();
  gsk_path_builder_add_rounded_rect(builder, &center);
  GskPath* path = gsk_path_builder_free_to_path(builder);
  strokePath(path, width, color, lineStyle, snapshot);
  gsk_path_unref(path);
}

bool sameColor(const GdkRGBA& a, const GdkRGBA& b) {
  return gdk_rgba_equal(&a, &b);
}

// Draws each side with a border of its own as a straight line: sides that
// differ have no one line round the corners.
void strokeBorderSides(
    const ViewStyle& style,
    const graphene_rect_t& bounds,
    GtkSnapshot* snapshot) {
  const float left = bounds.origin.x;
  const float top = bounds.origin.y;
  const float right = left + bounds.size.width;
  const float bottom = top + bounds.size.height;
  const std::array<std::array<float, 4>, 4> sides{{
      {left,
       top + style.borderWidths[0] / 2,
       right,
       top + style.borderWidths[0] / 2},
      {right - style.borderWidths[1] / 2,
       top,
       right - style.borderWidths[1] / 2,
       bottom},
      {right,
       bottom - style.borderWidths[2] / 2,
       left,
       bottom - style.borderWidths[2] / 2},
      {left + style.borderWidths[3] / 2,
       bottom,
       left + style.borderWidths[3] / 2,
       top},
  }};
  for (size_t side = 0; side < sides.size(); ++side) {
    if (style.borderWidths[side] <= 0) {
      continue;
    }
    GskPathBuilder* builder = gsk_path_builder_new();
    gsk_path_builder_move_to(builder, sides[side][0], sides[side][1]);
    gsk_path_builder_line_to(builder, sides[side][2], sides[side][3]);
    GskPath* path = gsk_path_builder_free_to_path(builder);
    strokePath(
        path,
        style.borderWidths[side],
        style.borderColors[side],
        style.borderStyles[side],
        snapshot);
    gsk_path_unref(path);
  }
}

} // namespace

void snapshotBorder(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot) {
  if (std::ranges::none_of(
          style.borderWidths, [](float width) { return width > 0; })) {
    return;
  }
  if (std::ranges::all_of(style.borderStyles, [](LineStyle lineStyle) {
        return lineStyle == LineStyle::Solid;
      })) {
    gtk_snapshot_append_border(
        snapshot,
        &outline,
        style.borderWidths.data(),
        style.borderColors.data());
    return;
  }
  const bool uniform = std::ranges::all_of(
      std::array<size_t, 3>{1, 2, 3}, [&style](size_t side) {
        return style.borderWidths[side] == style.borderWidths[0] &&
            style.borderStyles[side] == style.borderStyles[0] &&
            sameColor(style.borderColors[side], style.borderColors[0]);
      });
  if (uniform) {
    strokeBox(
        outline,
        style.borderWidths[0],
        style.borderColors[0],
        style.borderStyles[0],
        snapshot);
  } else {
    strokeBorderSides(style, outline.bounds, snapshot);
  }
}

void pushFilters(const ViewStyle& style, GtkSnapshot* snapshot) {
  // The last pushed applies first.
  for (auto filter = style.filters.rbegin(); filter != style.filters.rend();
       ++filter) {
    switch (filter->kind) {
      case ViewFilter::Kind::Blur:
        gtk_snapshot_push_blur(snapshot, filter->blurRadius);
        break;
      case ViewFilter::Kind::ColorMatrix:
        gtk_snapshot_push_color_matrix(
            snapshot, &filter->colorMatrix, &filter->colorOffset);
        break;
      case ViewFilter::Kind::DropShadow:
        gtk_snapshot_push_shadow(snapshot, &filter->shadow, 1);
        break;
    }
  }
}

void popFilters(const ViewStyle& style, GtkSnapshot* snapshot) {
  for (size_t count = 0; count < style.filters.size(); ++count) {
    gtk_snapshot_pop(snapshot);
  }
}

void snapshotOutline(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot) {
  const auto& line = style.outline;
  if (line.width <= 0) {
    return;
  }
  GskRoundedRect box = outline;
  const float grow = -(line.offset + line.width);
  gsk_rounded_rect_shrink(&box, grow, grow, grow, grow);
  strokeBox(box, line.width, line.color, line.style, snapshot);
}

} // namespace rngtk
