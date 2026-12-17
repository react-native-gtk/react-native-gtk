#pragma once

// The view widget's state, which its parts share: the widget itself
// (ViewWidget.cpp), its surface's settling (SurfaceSettling.cpp) and hit
// testing (ViewHitTesting.cpp). Nothing else includes it, as GTK keeps a
// widget's private header to the files of that widget.

#include "input/KeyboardFocus.h"
#include "input/SurfacePointerHandler.h"
#include "input/SurfaceTouchHandler.h"
#include "mounting/SurfaceSettling.h"
#include "mounting/ViewWidget.h"

#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <vector>

namespace rngtk {

// A layer over a surface, as showSurfaceLayer shows it.
struct SurfaceLayer {
  GtkWidget* widget;
  // A reference to what had the keyboard focus when the layer showed, or
  // null.
  GtkWidget* previousFocus;
};

struct ViewState {
  facebook::react::Tag tag{};
  facebook::react::PointerEventsMode pointerEvents{};
  facebook::react::EdgeInsets hitSlop{};
  // While the view handles clicks, the gesture that claims their presses,
  // which the widget owns.
  GtkGesture* clickGesture{nullptr};
  ViewFocusHandlers focusHandlers;
  // Sends focusHandlers' onFocus and onBlur.
  std::unique_ptr<KeyboardFocusWatch> focusWatch;
  facebook::react::Rect frame;
  // As its layout's, which its native child takes too.
  GtkTextDirection direction{GTK_TEXT_DIR_NONE};
  GskTransform* transform{nullptr};
  ViewStyle style;
  ViewContentSnapshot snapshotContent;
  // A GTK widget showing the view's content, such as a text editor.
  GtkWidget* nativeChild{nullptr};
  facebook::react::EdgeInsets nativeChildInsets{};
  int nativeChildBaseline{-1};
  // The component view that shows the view, if any.
  ComponentView* componentView{nullptr};
  // Whether the component draws the native child, rather than the view.
  bool isNativeChildDrawnByComponent{false};
  // Whether assistive technologies skip the view and its descendants.
  bool isAccessibilityHidden{false};
  // Whether assistive technologies skip its native child.
  bool isNativeChildAccessibilityHidden{false};
  // Whether, in a GTK widget, it asks for no minimum size.
  bool hasNoMinimumSize{false};
  bool isSurfaceRoot{false};
  // The layers shown over the surface, the topmost last.
  std::vector<SurfaceLayer> layers;
  // For a surface's root: what finds the views touches and the pointer go
  // to (setSurfaceTouchTargets).
  FindSurfaceTouchTarget findTouchTarget;
  SurfacePointerHandler::IsViewInside isViewInside;
  // For a view a GTK widget holds outside its surface's widgets, while it
  // takes the input on it (setViewTakesSurfaceInput). The pointer handler
  // uses the touch handler, so it goes first.
  std::unique_ptr<SurfaceTouchHandler> touchHandler;
  std::unique_ptr<SurfacePointerHandler> pointerHandler;

  // What its surface's settling keeps (SurfaceSettling.cpp).

  // For a surface's root: what runs with each new size, and its last.
  std::function<void(int, int)> onResize;
  int width{-1};
  int height{-1};
  // For a surface's root: what commits what GTK says of its views' sizes.
  SizedByGtkCommit commitSizedByGtk;
  // For a view GTK sizes: what runs with what GTK says of its size, and what
  // it said last.
  std::function<void(const SizedByGtkState&)> onSizedByGtk;
  SizedByGtkState sizedByGtk;
  // For a view GTK sizes: the widget a container holds in its place, if any,
  // which GTK places for it.
  GtkWidget* containerChild{nullptr};
  // The view whose child it is in React Native's tree, while it is mounted,
  // which a GTK widget it holds may stand between.
  RngtkView* reactParent{nullptr};
  // Whether its surface's settling reads where GTK placed it.
  bool isPlacedByGtk{false};
  // While the surface's settling measures its native child.
  bool isMeasuredByGtk{false};
  // Whether it waits for the surface to settle, with its children unplaced.
  bool isSettling{false};
};

ViewState* stateOf(gpointer view);

// Whether a component put the view in a GTK widget, rather than in its
// parent view.
bool isInNativeWidget(GtkWidget* widget);

// Whether GTK sizes the view, as its component asks, where a GTK widget holds
// it. React Native's layout sizes every other view.
bool isSizedByGtk(GtkWidget* widget);

// Whether the container of a view GTK sizes fills it along `orientation`, as
// GTK fills a widget aligned GTK_ALIGN_FILL or GTK_ALIGN_BASELINE_FILL, so it
// takes what GTK allocates it there, rather than asking for what it holds.
bool isFilled(GtkWidget* widget, GtkOrientation orientation);

// The native child's natural size: its natural width, and its height for
// `width`, the width it has in the view, which it may trade height for, as a
// label that wraps does. Its minimum width at least, as GTK allows no less.
facebook::react::Size naturalSize(GtkWidget* child, int width);

// Places the view's children at their frames: as GTK allocates the view, or,
// for a new size, once the surface has settled it.
void placeChildren(GtkWidget* widget, int width, int height);

// The view `widget` is, or is in, the innermost, or null.
RngtkView* viewOfWidget(GtkWidget* widget);

// The root view of the surface `widget` is in, or null.
RngtkView* surfaceRootOf(GtkWidget* widget);

// What the view tells its surface's settling (SurfaceSettling.cpp), as GTK
// realizes, allocates, maps and unmaps it, and as its native child changes.

// So the surface already settles when GTK first allocates the view.
void settleOnRealize(GtkWidget* view);
// Keeps what GTK says of the view's size. Returns whether the view waits for
// the surface to settle before it places its children, as a new size does.
bool settleOnAllocate(GtkWidget* view, int width, int height);
// GTK places it while it is mapped, or the settling measures its native
// child.
void settleOnMap(GtkWidget* view);
void settleOnUnmap(GtkWidget* view);
void settleOnNativeChildChange(GtkWidget* view);

} // namespace rngtk
