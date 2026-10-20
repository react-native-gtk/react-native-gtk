#pragma once

#include <gtk/gtk.h>

#include <array>
#include <vector>

// What a view draws, one layer per function, as Android draws a view with
// separate drawables (BackgroundDrawable, BorderDrawable and the box shadow
// drawables). The view's widget draws the layers in CSS's order, with its
// component's content, such as an image or text, between the background and
// the children.
namespace rngtk {

// A shadow of a view's box, as CSS's box-shadow.
struct ViewShadow {
  GdkRGBA color{};
  graphene_point_t offset{};
  float blurRadius{0};
  float spreadDistance{0};
  // Drawn inside the view's border, rather than outside the view.
  bool inset{false};
};

// How a view draws itself, resolved from its props and layout.
struct ViewStyle {
  GdkRGBA backgroundColor{};
  // In GSK order: top left, top right, bottom right, bottom left.
  std::array<graphene_size_t, 4> cornerRadii{};
  // In GSK order: top, right, bottom, left.
  std::array<float, 4> borderWidths{};
  std::array<GdkRGBA, 4> borderColors{};
  // The first is drawn on top, as in CSS.
  std::vector<ViewShadow> shadows;
  bool clipsChildren{false};
};

// The view's outline: its bounds with the style's rounded corners, scaled
// down where they do not fit, as CSS does.
GskRoundedRect viewOutline(
    const ViewStyle& style,
    const graphene_rect_t& bounds);

// The outline minus the border, what CSS calls the padding box, which clips
// the view's content.
GskRoundedRect viewPaddingBox(
    const ViewStyle& style,
    const GskRoundedRect& outline);

// Draws the shadows that go outside the view (`inset` false) or inside its
// border (`inset` true), the last one first.
void snapshotBoxShadows(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    bool inset,
    GtkSnapshot* snapshot);

void snapshotBackground(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot);

void snapshotBorder(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot);

} // namespace rngtk
