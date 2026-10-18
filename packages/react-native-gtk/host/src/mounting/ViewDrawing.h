#pragma once

#include <gtk/gtk.h>
#include <react/renderer/graphics/RectangleEdges.h>
#include <react/renderer/imagemanager/primitives.h>

#include <array>
#include <optional>
#include <vector>

// What a view draws, one layer per function, as Android draws a view with
// separate drawables (BackgroundDrawable, BorderDrawable and the box shadow
// drawables). The view's widget draws the layers in CSS's order.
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

// An image a view shows as its content, as an Image component does.
struct ViewImage {
  // Null for none.
  GdkTexture* texture{nullptr};
  // The image's pixels per logical pixel.
  float scale{1};
  facebook::react::ImageResizeMode resizeMode{
      facebook::react::ImageResizeMode::Cover};
  // The image goes in the view's bounds minus these: its content box.
  facebook::react::EdgeInsets insets{};
  // Draws the image's shape in this color.
  std::optional<GdkRGBA> tintColor;
  float blurRadius{0};
};

// Text a view shows as its content, as a Paragraph does.
struct ViewText {
  // Null for none.
  PangoLayout* layout{nullptr};
  // Where the layout's top left corner goes.
  graphene_point_t origin{};
  std::optional<graphene_rect_t> clip;
  // Runs that set no color take the theme's text color, at this opacity, as
  // a TextInput's default placeholder does.
  float themeColorOpacity{1};
};

// The view's outline: its bounds with the style's rounded corners, scaled
// down where they do not fit, as CSS does.
GskRoundedRect viewOutline(
    const ViewStyle& style,
    const graphene_rect_t& bounds);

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

// Draws the image in its content box, clipped to the inside of the border.
void snapshotImage(
    const ViewImage& image,
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot);

// `themeColor` is the view's color from the theme, which follows the color
// scheme.
void snapshotText(
    const ViewText& text,
    const GdkRGBA& themeColor,
    GtkSnapshot* snapshot);

void snapshotBorder(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot);

} // namespace rngtk
