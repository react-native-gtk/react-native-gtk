#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/primitives.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/graphics/Rect.h>

#include <array>
#include <functional>
#include <optional>

G_BEGIN_DECLS

// The widget for every React Native view: it draws the view's background and
// border, and places its children at the frames React Native computed.
#define RNGTK_TYPE_VIEW (rngtk_view_get_type())
G_DECLARE_FINAL_TYPE(RngtkView, rngtk_view, RNGTK, VIEW, GtkWidget)

G_END_DECLS

namespace rngtk {

// How a view draws itself, resolved from its props and layout.
struct ViewStyle {
  GdkRGBA backgroundColor{};
  // In GSK order: top left, top right, bottom right, bottom left.
  std::array<graphene_size_t, 4> cornerRadii{};
  // In GSK order: top, right, bottom, left.
  std::array<float, 4> borderWidths{};
  std::array<GdkRGBA, 4> borderColors{};
  bool clipsChildren{false};
};

// Returns a new floating reference to a widget for the view with `tag`.
GtkWidget* createViewWidget(facebook::react::Tag tag);

// Sets where the view goes in its parent, in logical pixels.
void setViewFrame(RngtkView* view, const facebook::react::Rect& frame);

void setViewStyle(RngtkView* view, const ViewStyle& style);

// Draws `layout` over the background, with its top left corner at `origin`
// and clipped to `clip` if set. Takes ownership of `layout`, which can be
// null to draw no text.
void setViewText(
    RngtkView* view,
    PangoLayout* layout,
    graphene_point_t origin,
    std::optional<graphene_rect_t> clip);

void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents);

struct HitTestResult {
  facebook::react::Tag tag;
  // The point in the coordinates of the view that was hit.
  facebook::react::Point point;
};

// Finds the view under `point`, given in `view`'s coordinates, as React Native
// does: the topmost child wins, pointerEvents can exclude a view or its
// children, and children outside their parent are hit unless it clips them.
std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point);

// Calls `callback` whenever GTK allocates the view a new size. The root view
// of a surface uses it, as it takes its size from the window.
void setViewResizeCallback(
    RngtkView* view,
    std::function<void(int width, int height)> callback);

} // namespace rngtk
