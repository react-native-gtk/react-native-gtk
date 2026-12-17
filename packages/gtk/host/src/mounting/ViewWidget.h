#pragma once

// What the host does with the view widget, beyond what component views do
// with it (rngtk/View.h).

#include "input/KeyEvents.h"
#include "input/SurfacePointerHandler.h"
#include "input/SurfaceTouchHandler.h"
#include "mounting/ViewDrawing.h"

#include <React/Graphics.h>
#include <React/RendererCore.h>
#include <React/View.h>
#include <gtk/gtk.h>
#include <rngtk/View.h>

#include <functional>
#include <optional>

namespace rngtk {

// Returns a new floating reference to a widget for the view with `tag`, of
// `type`: RngtkView, or what a component derives from it.
GtkWidget* createViewWidget(
    facebook::react::Tag tag,
    GType type = RNGTK_TYPE_VIEW);

// Fills the view again along both axes, as a parent view places its
// children, once the component that held it lets it go: a component's GTK
// widget aligns the views it holds as GTK's containers align their children
// (<rngtk/Slot.h>), and only while it holds them.
void resetViewAlignment(RngtkView* view);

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

// Sets the direction the view and its native child lay out and read in, as
// its layout's: GTK mirrors its widgets right to left, and moves the keyboard
// focus through the view's children in that order. A GTK widget takes no
// direction from its parent, so the native child takes the view's.
void setViewDirection(
    RngtkView* view,
    facebook::react::LayoutDirection layoutDirection);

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

// Finds the view a touch or the pointer at `point`, in the coordinates of
// `from`, a view of the surface, goes to, from those in `from`.
using FindSurfaceTouchTarget = std::function<
    std::optional<TouchTarget>(RngtkView* from, facebook::react::Point point)>;

// What a surface's root finds touch targets with, for the views GTK widgets
// hold outside its widgets that take its input (setViewTakesSurfaceInput),
// as the surface's own input handlers find them.
void setSurfaceTouchTargets(
    RngtkView* root,
    FindSurfaceTouchTarget findTouchTarget,
    SurfacePointerHandler::IsViewInside isViewInside);

#ifdef RNGTK_DEV
// Whether a view is placing its children, which nothing may change the views
// during, as GTK then allocates them.
bool isPlacingViews();
#endif

// How far outside its frame the view still takes presses.
void setViewHitSlop(
    RngtkView* view,
    const facebook::react::EdgeInsets& hitSlop);

// Which of the view's points take presses (pointerEvents), for the host's
// hit testing and for GTK's own widgets'.
void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents);

// Whether the view handles clicks (onClick), as the views of all of React
// Native's press APIs do (Pressable, the touchables, Text with onPress), and
// isn't disabled. Its presses of the primary button or a finger are then its
// own, as a GtkButton's are: their release claims them, once GTK's widgets in
// the view have had it, so the widgets around it don't take them too. A
// header bar's window handle then takes no two quick clicks for a double
// click, which would maximize the window and lose the second, and an
// activatable list row doesn't activate as well.
void setViewHandlesClicks(RngtkView* view, bool handlesClicks);

// What a view calls when it takes the keyboard focus, when it loses it, when
// Enter or Space activates it while it has it, and with each key pressed or
// released while it, or a widget in it, has it.
struct ViewFocusHandlers {
  std::function<void()> onFocus;
  std::function<void()> onBlur;
  std::function<void()> onActivate;
  std::function<void(bool pressed, const KeyEvent& event)> onKey;
};

// Whether the view takes the keyboard focus, which Tab and Shift+Tab move
// as GTK moves them, by position.
void setViewFocusable(RngtkView* view, bool focusable);

void setViewFocusHandlers(RngtkView* view, ViewFocusHandlers handlers);

// Takes the keyboard focus from the view, as ref.blur() does, if it, or the
// GTK widget its component shows, has it, rather than a view in it, as the
// web's blur() does. The window then has none.
void blurView(RngtkView* view);

// Gives `widget`, a view or a GTK widget a component shows, the keyboard
// focus, which assistive technologies follow, as AccessibilityInfo's focus
// moves theirs on Android and iOS. One that does not take it, such as a
// heading, takes it until it loses it, without a Tab stop once it has.
// False if it cannot, as when it is insensitive or out of a window.
bool focusForAccessibility(GtkWidget* widget);

// Whether a layer over the surface `widget` is in covers it
// (showSurfaceLayer): any but the topmost layer's, while one shows, which
// then takes the keyboard's shortcuts, as a modal dialog does.
bool isUnderSurfaceLayer(GtkWidget* widget);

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

} // namespace rngtk
