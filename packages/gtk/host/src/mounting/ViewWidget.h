#pragma once

// What the host does with the view widget, beyond what component views do
// with it (rngtk/View.h).

#include "mounting/ViewDrawing.h"

#include <gtk/gtk.h>
#include <react/renderer/components/view/primitives.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/core/ShadowNodeFamily.h>
#include <react/renderer/graphics/Rect.h>
#include <rngtk/SizedByGtk.h>
#include <rngtk/View.h>

#include <functional>
#include <optional>
#include <vector>

namespace rngtk {

// Returns a new floating reference to a widget for the view with `tag`, of
// `type`: RngtkView, or what a component derives from it.
GtkWidget* createViewWidget(
    facebook::react::Tag tag,
    GType type = RNGTK_TYPE_VIEW);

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

// Fills the view again along both axes, as a parent view places its
// children, once the component that held it lets it go: a component's GTK
// widget aligns the views it holds as GTK's containers align their children
// (<rngtk/Slot.h>), and only while it holds them.
void resetViewAlignment(RngtkView* view);

// Has GTK place `widget` in the view's place, for a view GTK sizes that a
// container holds its component's widget in place of (containerChildOf): the
// view takes the widget's size, where GTK places it, read as the surface
// settles. Null for the view itself.
void setViewSizedByGtkContainerChild(RngtkView* view, GtkWidget* widget);

// Sets the component view that shows the view, which componentViewOf
// returns, or null.
void setViewComponentView(RngtkView* view, ComponentView* componentView);

// Inserts `child` as the `index`th child of `parent`, as a mount does.
void insertViewChild(RngtkView* parent, GtkWidget* child, int index);

// Removes `child` from its parent, as a mount does.
void removeViewChild(GtkWidget* child);

// Sets where the view goes in its parent, in logical pixels. A view that a
// component puts in a GTK widget, such as a ScrollView's content container
// in its viewport, measures as the frame's size instead, so the GTK widget
// gives it that size.
void setViewFrame(RngtkView* view, const facebook::react::Rect& frame);

facebook::react::Rect viewFrame(RngtkView* view);

// Makes a view in a GTK widget ask for no minimum size, only for its frame as
// its natural size, as a scrolled window should not grow to its content.
void setViewHasNoMinimumSize(RngtkView* view, bool hasNoMinimumSize);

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

#ifdef RNGTK_DEV
// Whether a view is placing its children, which nothing may change the views
// during, as GTK then allocates them.
bool isPlacingViews();
#endif

// How far outside its frame the view still takes presses.
void setViewHitSlop(
    RngtkView* view,
    const facebook::react::EdgeInsets& hitSlop);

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

// Gives `widget`, a view or a GTK widget a component shows, the keyboard
// focus, which assistive technologies follow, as AccessibilityInfo's focus
// moves theirs on Android and iOS. One that does not take it, such as a
// heading, takes it until it loses it, without a Tab stop once it has.
// False if it cannot, as when it is insensitive or out of a window.
bool focusForAccessibility(GtkWidget* widget);

// Sets the view's role for assistive technologies. GTK sets a widget's role
// only while it is out of a window, so a view in one leaves its parent and
// comes back, keeping the keyboard focus.
void setViewAccessibleRole(RngtkView* view, GtkAccessibleRole role);

// Hides the view and its descendants from assistive technologies, or shows
// them, as Android's importantForAccessibility no-hide-descendants and iOS's
// accessibilityElementsHidden do.
void setViewAccessibilityHidden(RngtkView* view, bool hidden);

// Hides the view's native child from assistive technologies, as what it shows
// is the view's to describe, keeping the view itself.
void setViewNativeChildAccessibilityHidden(RngtkView* view, bool hidden);

// Hides the view from assistive technologies again if it is, after a GTK
// widget mapped it, which shows it to them, as a component's container does
// to the views it holds: now, and whenever that widget maps again.
void updateViewAccessibilityHidden(RngtkView* view);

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

} // namespace rngtk
