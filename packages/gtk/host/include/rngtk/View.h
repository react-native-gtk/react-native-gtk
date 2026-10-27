#pragma once

// The widget of every React Native view, as component views use it. Part of
// the host's public API, versioned with the platform. Main thread only.

#include <gtk/gtk.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/graphics/RectangleEdges.h>

#include <functional>

G_BEGIN_DECLS

// The widget for every React Native view: it draws the view, and places its
// children at the frames React Native computed.
#define RNGTK_TYPE_VIEW (rngtk_view_get_type())
G_DECLARE_FINAL_TYPE(RngtkView, rngtk_view, RNGTK, VIEW, GtkWidget)

G_END_DECLS

namespace rngtk {

class ComponentView;

facebook::react::Tag viewTag(RngtkView* view);

// The component view that shows the view, or null for a plain view. A
// container tells its children apart by theirs, as iOS's component views do
// by their classes.
ComponentView* componentViewOf(RngtkView* view);

// Lets the GTK widget a component puts the view in size it, as a toolbar
// view sizes its content: the view takes the size GTK allocates it, as a
// surface's root does, and asks for none, and `onResize` runs with each new
// size, before the view places its children, for the component to lay it out
// at that size, through its shadow node's state. Null makes it measure as its
// frame again, as views in GTK widgets do.
void setViewSizedByGtk(
    RngtkView* view,
    std::function<void(int width, int height)> onResize);

// Lets the GTK widget a component puts the view in size its width, as a
// toolbar view sizes its bars to its own width, which their layout stretches
// them to as well: the view asks for no width, and takes the one GTK
// allocates it. It still asks for its frame's height. False makes it ask for
// its frame's width again.
void setViewWidthSizedByGtk(RngtkView* view, bool sizedByGtk);

// Shows `child`, a GTK widget, as the view's content, below its React
// children. Replaces any previous one; null removes it.
void setViewNativeChild(RngtkView* view, GtkWidget* child);

// Places the native child inside the view's bounds minus `insets`, with its
// baseline `baseline` pixels below its top, or where it chooses for -1.
void setViewNativeChildLayout(
    RngtkView* view,
    const facebook::react::EdgeInsets& insets,
    int baseline);

// Shows `layer`, a GTK widget, over the surface `view` is in, as a modal shows
// its content: it fills the surface, above its views and the layers shown
// before it. Only the topmost layer takes touches, the pointer and the
// keyboard focus, which moves into it, or to the layer itself while nothing
// in it takes the focus. Returns false, showing nothing, while the view is in
// no surface.
bool showSurfaceLayer(RngtkView* view, GtkWidget* layer);

// Hides a layer that showSurfaceLayer showed. The keyboard focus goes back to
// where it was when the layer showed, if the layer was the topmost one.
void hideSurfaceLayer(GtkWidget* layer);

} // namespace rngtk
