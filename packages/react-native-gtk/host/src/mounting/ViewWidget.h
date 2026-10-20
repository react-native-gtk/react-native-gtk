#pragma once

#include "mounting/ViewDrawing.h"

#include <gtk/gtk.h>
#include <react/renderer/components/view/primitives.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/graphics/Rect.h>
#include <react/renderer/graphics/RectangleEdges.h>

#include <functional>
#include <optional>

G_BEGIN_DECLS

// The widget for every React Native view: it draws the view, and places its
// children at the frames React Native computed.
#define RNGTK_TYPE_VIEW (rngtk_view_get_type())
G_DECLARE_FINAL_TYPE(RngtkView, rngtk_view, RNGTK, VIEW, GtkWidget)

G_END_DECLS

namespace rngtk {

// Returns a new floating reference to a widget for the view with `tag`.
GtkWidget* createViewWidget(facebook::react::Tag tag);

// Makes the view a surface's root: it takes its size from where it is put,
// and calls `onResize` whenever GTK allocates it a new size, so the surface
// can be laid out to fit.
void makeViewSurfaceRoot(
    RngtkView* view,
    std::function<void(int width, int height)> onResize);

// Inserts `child` as the `index`th child of `parent`, as a mount does.
void insertViewChild(RngtkView* parent, GtkWidget* child, int index);

// Removes `child` from its parent, as a mount does.
void removeViewChild(GtkWidget* child);

facebook::react::Tag viewTag(RngtkView* view);

// Sets where the view goes in its parent, in logical pixels. A view that a
// component puts in a GTK widget, such as a ScrollView's content container
// in its viewport, measures as the frame's size instead, so the GTK widget
// gives it that size.
void setViewFrame(RngtkView* view, const facebook::react::Rect& frame);

// Sets the view's transform, from its top left corner. Takes ownership of
// `transform`, which is null for none. A view in a GTK widget ignores it, as
// the GTK widget places it.
void setViewTransform(RngtkView* view, GskTransform* transform);

void setViewStyle(RngtkView* view, const ViewStyle& style);

// Draws a component's content, such as an image or text, in the view's
// coordinates: above the background and inset shadows, below the children
// and the border. `paddingBox` is the view inside its border, with its
// rounded corners. Null draws none.
using ViewContentSnapshot = std::function<
    void(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox)>;

void setViewContentSnapshot(
    RngtkView* view,
    ViewContentSnapshot snapshotContent);

void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents);

// What a view calls when it takes the keyboard focus, when it loses it, and
// when Enter or Space activates it while it has it.
struct ViewFocusHandlers {
  std::function<void()> onFocus;
  std::function<void()> onBlur;
  std::function<void()> onActivate;
};

// Whether the view takes the keyboard focus, which Tab and Shift+Tab move
// as GTK moves them, by position.
void setViewFocusable(RngtkView* view, bool focusable);

void setViewFocusHandlers(RngtkView* view, ViewFocusHandlers handlers);

struct HitTestResult {
  facebook::react::Tag tag;
  // The point in the coordinates of the view that was hit.
  facebook::react::Point point;
};

// Finds the view under `point`, given in `view`'s coordinates, as React Native
// does: the topmost child wins, pointerEvents can exclude a view or its
// children, children outside their parent are hit unless it clips them, and
// transforms apply. Looks for views inside the GTK widgets components add
// too, such as a ScrollView's content container, with its scroll offset.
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

} // namespace rngtk
