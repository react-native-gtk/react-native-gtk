#include "mounting/ViewHitTesting.h"

#include "mounting/ViewWidgetPrivate.h"

namespace rngtk {

namespace {

// Hit tests the children of `widget`, a view or a GTK widget a component
// added, at `point` in its coordinates. The last child is drawn on top. GTK
// knows where each child is, with its transform and any scrolling; a child
// that cannot be located, such as one scaled to nothing, is not hit, nor is
// one that GTK does not target either. A scrollbar GTK shows there takes the
// press, for `view`, the view around it: what is below it is not pressed.
std::optional<HitTestResult>
hitTestChildren(RngtkView* view, GtkWidget* widget, graphene_point_t point) {
  for (GtkWidget* child = gtk_widget_get_last_child(widget); child != nullptr;
       child = gtk_widget_get_prev_sibling(child)) {
    graphene_point_t childPoint;
    // A popover is a surface of its own, whose views take the input on it
    // (setViewTakesSurfaceInput).
    if (GTK_IS_NATIVE(child) || !gtk_widget_get_mapped(child) ||
        !gtk_widget_get_can_target(child) ||
        !gtk_widget_compute_point(widget, child, &point, &childPoint)) {
      continue;
    }
    if (RNGTK_IS_VIEW(child)) {
      if (auto hit = hitTestView(
              RNGTK_VIEW(child), {.x = childPoint.x, .y = childPoint.y})) {
        return hit;
      }
      continue;
    }
    if (GTK_IS_SCROLLBAR(child) &&
        gtk_widget_contains(child, childPoint.x, childPoint.y) &&
        gtk_widget_pick(child, childPoint.x, childPoint.y, GTK_PICK_DEFAULT) !=
            nullptr) {
      graphene_point_t viewPoint;
      if (gtk_widget_compute_point(
              child, GTK_WIDGET(view), &childPoint, &viewPoint)) {
        return HitTestResult{
            .tag = stateOf(view)->tag,
            .point = {.x = viewPoint.x, .y = viewPoint.y}};
      }
    }
    // A GTK widget that clips its children, such as a viewport, hides the
    // views in it outside its bounds.
    const bool inside = childPoint.x >= 0 && childPoint.y >= 0 &&
        childPoint.x < gtk_widget_get_width(child) &&
        childPoint.y < gtk_widget_get_height(child);
    if (!inside && gtk_widget_get_overflow(child) == GTK_OVERFLOW_HIDDEN) {
      continue;
    }
    if (auto hit = hitTestChildren(view, child, childPoint)) {
      return hit;
    }
  }
  return std::nullopt;
}

} // namespace

std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point) {
  using facebook::react::PointerEventsMode;

  const auto* state = stateOf(view);
  if (state->pointerEvents == PointerEventsMode::None) {
    return std::nullopt;
  }
  GtkWidget* widget = GTK_WIDGET(view);
  // Only a surface's topmost layer takes touches while it has one.
  if (!state->layers.empty()) {
    GtkWidget* layer = state->layers.back().widget;
    const graphene_point_t surfacePoint{point.x, point.y};
    graphene_point_t layerPoint;
    if (!gtk_widget_compute_point(widget, layer, &surfacePoint, &layerPoint)) {
      return std::nullopt;
    }
    return hitTestChildren(view, layer, layerPoint);
  }
  const bool inside = point.x >= 0 && point.y >= 0 &&
      point.x < gtk_widget_get_width(widget) &&
      point.y < gtk_widget_get_height(widget);
  if (!inside && state->style.clipsChildren) {
    return std::nullopt;
  }

  if (state->pointerEvents != PointerEventsMode::BoxOnly) {
    if (auto hit = hitTestChildren(view, widget, {point.x, point.y})) {
      return hit;
    }
  }

  const auto& slop = state->hitSlop;
  const bool insideSlop = point.x >= -slop.left && point.y >= -slop.top &&
      point.x < gtk_widget_get_width(widget) + slop.right &&
      point.y < gtk_widget_get_height(widget) + slop.bottom;
  if (insideSlop && state->pointerEvents != PointerEventsMode::BoxNone) {
    return HitTestResult{.tag = state->tag, .point = point};
  }
  return std::nullopt;
}

} // namespace rngtk
