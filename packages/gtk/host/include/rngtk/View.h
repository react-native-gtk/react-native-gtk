#pragma once

// The widget of every React Native view, as component views use it. Part of
// the host's public API, versioned with the platform. Main thread only.

#include <React/Graphics.h>
#include <React/RendererCore.h>
#include <gtk/gtk.h>

G_BEGIN_DECLS

// The widget for every React Native view: it draws the view, and places its
// children at the frames React Native computed. A component derives from it
// when its views must implement one of GTK's interfaces, which GTK asks of a
// widget's type, as a paragraph's implements GtkAccessibleText.
#define RNGTK_TYPE_VIEW (rngtk_view_get_type())
G_DECLARE_DERIVABLE_TYPE(RngtkView, rngtk_view, RNGTK, VIEW, GtkWidget)

struct _RngtkViewClass {
  GtkWidgetClass parent_class;
};

G_END_DECLS

namespace rngtk {

class ComponentView;

facebook::react::Tag viewTag(RngtkView* view);

// The component view that shows the view, or null for a plain view. A
// container tells its children apart by theirs, as iOS's component views do
// by their classes.
ComponentView* componentViewOf(RngtkView* view);

// The GTK widget a container widget holds in the view's place, which its
// component sets (SizedByGtk::setContainerChild), as a list box holds a row's
// GtkListBoxRow, or null for the view itself. Containers that hold such
// components ask for it in mountChild.
GtkWidget* containerChildOf(RngtkView* view);

// Shows `child`, a GTK widget, as the view's content, below its React
// children. Replaces any previous one; null removes it.
void setViewNativeChild(RngtkView* view, GtkWidget* child);

// Places the native child inside the view's bounds minus `insets`, with its
// baseline `baseline` pixels below its top, or where it chooses for -1.
void setViewNativeChildLayout(
    RngtkView* view,
    const facebook::react::EdgeInsets& insets,
    int baseline);

// Whether the component draws the native child itself, with
// gtk_widget_snapshot_child in snapshotContent, as a paragraph clips its
// selection's to the selected text. Otherwise the view draws it, whole.
void setViewNativeChildDrawnByComponent(RngtkView* view, bool drawnByComponent);

// Hides the view's native child from assistive technologies, as what it shows
// is the view's to describe, keeping the view itself.
void setViewNativeChildAccessibilityHidden(RngtkView* view, bool hidden);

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

// Whether `view` takes its surface's input while a GTK widget holds it
// outside the surface's widgets, as a dialog holds its content: presses,
// touches and the pointer on it then reach the views in it as they reach
// the surface's, in its coordinates, as iOS's modals take their own. The
// views in it are of its React parent's surface wherever GTK puts them. A
// component sets it once its widget holds the view there, and unsets it
// before it lets the view go.
void setViewTakesSurfaceInput(RngtkView* view, bool takesInput);

} // namespace rngtk
