#pragma once

// The widget of every React Native view, as component views use it. Part of
// the host's public API, versioned with the platform. Main thread only.

#include <gtk/gtk.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/graphics/RectangleEdges.h>

G_BEGIN_DECLS

// The widget for every React Native view: it draws the view, and places its
// children at the frames React Native computed.
#define RNGTK_TYPE_VIEW (rngtk_view_get_type())
G_DECLARE_FINAL_TYPE(RngtkView, rngtk_view, RNGTK, VIEW, GtkWidget)

G_END_DECLS

namespace rngtk {

facebook::react::Tag viewTag(RngtkView* view);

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
