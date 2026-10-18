#pragma once

#include "input/SurfaceTouchHandler.h"

#include <gtk/gtk.h>
#include <react/renderer/components/view/TouchEventEmitter.h>

#include <optional>

namespace rngtk {

using namespace facebook::react;

// Sends React Native the pointer events of a mouse moving over a surface, as
// iOS does: pointermove to the view under the pointer, and pointerleave when
// the pointer leaves the surface. React Native derives pointerenter,
// pointerleave, pointerover and pointerout from them (PointerEventsProcessor),
// which drive Pressable's onHoverIn and onHoverOut.
class SurfacePointerHandler {
 public:
  // Finds the view under a point of the surface, as for touches.
  using FindTarget = SurfaceTouchHandler::FindTouchTarget;

  SurfacePointerHandler(GtkWidget* surfaceView, FindTarget findTarget);
  ~SurfacePointerHandler();

  SurfacePointerHandler(const SurfacePointerHandler&) = delete;
  SurfacePointerHandler& operator=(const SurfacePointerHandler&) = delete;

  // Points are in the surface's coordinates. Also used to simulate input.
  void pointerMoved(Point point, GdkModifierType state);
  void pointerLeft();

 private:
  PointerEvent pointerEvent(Point point, const TouchTarget& target) const;

  GtkEventController* controller_;
  FindTarget findTarget_;
  // Where the last event went, and the pointer's position then.
  std::optional<TouchTarget> lastTarget_;
  Point lastPoint_;
  GdkModifierType state_{};
};

} // namespace rngtk
