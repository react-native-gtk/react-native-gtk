#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/primitives.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/graphics/Color.h>
#include <react/renderer/graphics/Rect.h>
#include <react/renderer/graphics/RectangleEdges.h>
#include <react/renderer/imagemanager/primitives.h>

#include <array>
#include <functional>
#include <optional>
#include <vector>

G_BEGIN_DECLS

// The widget for every React Native view: it draws the view's background and
// border, and places its children at the frames React Native computed.
#define RNGTK_TYPE_VIEW (rngtk_view_get_type())
G_DECLARE_FINAL_TYPE(RngtkView, rngtk_view, RNGTK, VIEW, GtkWidget)

G_END_DECLS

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

// `color`, or `undefinedColor` when it is not set.
GdkRGBA toGdkRGBA(
    const facebook::react::SharedColor& color,
    GdkRGBA undefinedColor);

// Returns a new floating reference to a widget for the view with `tag`.
GtkWidget* createViewWidget(facebook::react::Tag tag);

// Inserts `child` as the `index`th child of `parent`, as a mount does.
void insertViewChild(RngtkView* parent, GtkWidget* child, int index);

// Removes `child` from its parent, as a mount does.
void removeViewChild(GtkWidget* child);

facebook::react::Tag viewTag(RngtkView* view);

// Sets where the view goes in its parent, in logical pixels.
void setViewFrame(RngtkView* view, const facebook::react::Rect& frame);

// Sets the view's transform, from its top left corner. Takes ownership of
// `transform`, which is null for none. A ScrollView's content container
// ignores it, as GtkViewport places it.
void setViewTransform(RngtkView* view, GskTransform* transform);

void setViewStyle(RngtkView* view, const ViewStyle& style);

// Draws `layout` over the background, with its top left corner at `origin`
// and clipped to `clip` if set. Takes ownership of `layout`, which can be
// null to draw no text.
void setViewText(
    RngtkView* view,
    PangoLayout* layout,
    graphene_point_t origin,
    std::optional<graphene_rect_t> clip);

// Draws `image` above the background, below the text and children, clipped
// to the inside of the border. The view keeps its own reference to the
// texture.
void setViewImage(RngtkView* view, const ViewImage& image);

void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents);

// Shows `cursor` while the pointer is over the view, unless a child sets
// its own. Auto shows the parent's.
void setViewCursor(RngtkView* view, facebook::react::Cursor cursor);

struct HitTestResult {
  facebook::react::Tag tag;
  // The point in the coordinates of the view that was hit.
  facebook::react::Point point;
};

// Finds the view under `point`, given in `view`'s coordinates, as React Native
// does: the topmost child wins, pointerEvents can exclude a view or its
// children, children outside their parent are hit unless it clips them, and
// transforms apply.
std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point);

// Shows `child`, a GTK widget, as the view's content, below its React
// children. Replaces any previous one; null removes it.
void setViewNativeChild(RngtkView* view, GtkWidget* child);

// Places the native child inside the view's bounds minus `insets`, with its
// baseline `baseline` pixels below its top, or where it chooses for -1.
void setViewNativeChildLayout(
    RngtkView* view,
    const facebook::react::EdgeInsets& insets,
    int baseline);

// Makes the view a ScrollView: it shows its one child, the content
// container, in a GtkScrolledWindow, which scrolls with scrollbars, the mouse
// wheel, the touchpad and touch drags.
void makeViewScrollable(RngtkView* view);

struct ScrollOptions {
  bool horizontal{false};
  bool showsHorizontalIndicator{true};
  bool showsVerticalIndicator{true};
};

// For a view made scrollable.
void setViewScrollOptions(RngtkView* view, const ScrollOptions& options);

struct ScrollMetrics {
  facebook::react::Point contentOffset;
  facebook::react::Size contentSize;
  facebook::react::Size containerSize;
};

// For a view made scrollable: shows `content`, the content container, in its
// scrolled window. Null removes it.
void setViewScrollContent(RngtkView* view, GtkWidget* content);

// For a view made scrollable: calls `callback` whenever it scrolls.
void setViewScrollCallback(
    RngtkView* view,
    std::function<void(const ScrollMetrics&)> callback);

// For a view made scrollable: scrolls so `offset` of the content is at the
// top left, or as close as the content allows.
void scrollViewTo(
    RngtkView* view,
    facebook::react::Point offset,
    bool animated);

// For a view made scrollable: scrolls to the end of the content.
void scrollViewToEnd(RngtkView* view, bool animated);

// Calls `callback` whenever GTK allocates the view a new size. The root view
// of a surface uses it, as it takes its size from the window.
void setViewResizeCallback(
    RngtkView* view,
    std::function<void(int width, int height)> callback);

} // namespace rngtk
