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

// How a border or outline draws its line.
enum class LineStyle { Solid, Dotted, Dashed };

// The line CSS's outline draws outside a view's box.
struct ViewOutline {
  float width{0};
  float offset{0};
  GdkRGBA color{};
  LineStyle style{LineStyle::Solid};
};

// A gradient over a view's box: linear, from `from` to `to`, or radial, about
// `from` with radii `radii`.
struct ViewGradient {
  bool radial{false};
  graphene_point_t from{};
  graphene_point_t to{};
  graphene_size_t radii{};
  std::vector<GskColorStop> stops;
};

// A filter over all a view draws, children included, as CSS's filter: one of
// these, by `kind`.
struct ViewFilter {
  enum class Kind { Blur, ColorMatrix, DropShadow };
  Kind kind{Kind::Blur};
  float blurRadius{0};
  graphene_matrix_t colorMatrix{};
  graphene_vec4_t colorOffset{};
  GskShadow shadow{};
};

// How a view draws itself, resolved from its props and layout.
struct ViewStyle {
  GdkRGBA backgroundColor{};
  // Over the background color. The first is drawn on top, as in CSS.
  std::vector<ViewGradient> gradients;
  // In GSK order: top left, top right, bottom right, bottom left.
  std::array<graphene_size_t, 4> cornerRadii{};
  // In GSK order: top, right, bottom, left.
  std::array<float, 4> borderWidths{};
  std::array<GdkRGBA, 4> borderColors{};
  std::array<LineStyle, 4> borderStyles{};
  ViewOutline outline;
  // The first is drawn on top, as in CSS.
  std::vector<ViewShadow> shadows;
  bool clipsChildren{false};
  // Whether the view, with its children, shows while its transform turns its
  // back to the viewer.
  bool backfaceVisible{true};
  // Applied first to last.
  std::vector<ViewFilter> filters;
};

// Whether two styles draw a view the same way.
bool operator==(const ViewStyle& a, const ViewStyle& b);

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

// Starts drawing through the style's filters, which popFilters ends.
void pushFilters(const ViewStyle& style, GtkSnapshot* snapshot);
void popFilters(const ViewStyle& style, GtkSnapshot* snapshot);

void snapshotOutline(
    const ViewStyle& style,
    const GskRoundedRect& outline,
    GtkSnapshot* snapshot);

} // namespace rngtk
