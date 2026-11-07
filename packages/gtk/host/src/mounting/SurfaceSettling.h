#pragma once

// How GTK's sizes reach React Native's layout, as the surface settles: once
// GTK has allocated a window's surface, the sizes it gave the surfaces' roots
// and the views GTK sizes (SizedByGtk) are committed, and the views place
// their children at the frames those commits give them, in the same frame.

#include <gtk/gtk.h>
#include <react/renderer/core/ShadowNodeFamily.h>
#include <react/renderer/core/State.h>
#include <rngtk/SizedByGtk.h>
#include <rngtk/View.h>

#include <functional>
#include <vector>

namespace rngtk {

// Makes the view a surface's root: it takes its size from where it is put,
// and calls `onResize` with each new size GTK allocates it, so the surface can
// be laid out to fit: once GTK has allocated the window, as the surface
// settles, before the view places its children and the frame paints.
void makeViewSurfaceRoot(
    RngtkView* view,
    std::function<void(int width, int height)> onResize);

// Lets GTK size the view, as SizedByGtk does: where a GTK widget holds it,
// the view asks for its native child's size, or, without one, along each axis
// its alignment fills, for none, and along the others, for its frame's size,
// and takes the size GTK allocates it, as a surface's root does; where a view
// holds it, it takes its frame. `onSize` runs with what GTK says of its size
// whenever that changes, as onResize does, so it can commit and mount. Null
// makes it measure as its frame again, as other views in GTK widgets do.
void setViewSizedByGtk(
    RngtkView* view,
    std::function<void(const SizedByGtkState& size)> onSize);

// What a view GTK sizes reports: what makes its family's newest state's data
// into data with what GTK says, as a React Native state update does, or null
// to leave it.
struct SizedByGtkUpdate {
  facebook::react::ShadowNodeFamily::Shared family;
  std::function<facebook::react::StateData::Shared(
      const facebook::react::State& newest)>
      update;
};

// Commits the updates a surface's views reported, in one commit.
using SizedByGtkCommit =
    std::function<void(std::vector<SizedByGtkUpdate>&& updates)>;

// Sets what commits the reports of the views of the surface `root` is the
// root of.
void setViewSizedByGtkCommit(RngtkView* root, SizedByGtkCommit commit);

// Reports what GTK says of a view's size, which its surface commits with the
// others' as it settles: in the layout running, or in the next. Nothing out
// of any window.
void reportSizedByGtk(RngtkView* view, SizedByGtkUpdate update);

// Sets the view's parent in React Native's tree, as a mount inserts it, or
// null as it removes it. A view GTK places reports its position from it.
void setViewReactParent(RngtkView* view, RngtkView* parent);

// Has GTK place `widget` in the view's place, for a view GTK sizes that a
// container holds its component's widget in place of (containerChildOf): the
// view takes the widget's size, where GTK places it, read as the surface
// settles. Null for the view itself.
void setViewSizedByGtkContainerChild(RngtkView* view, GtkWidget* widget);

} // namespace rngtk
