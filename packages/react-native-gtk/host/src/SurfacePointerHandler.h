#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/TouchEventEmitter.h>
#include <react/renderer/components/view/primitives.h>

#include <functional>
#include <vector>

namespace rngtk {

using namespace facebook::react;

// A view under the pointer.
struct PointerTarget {
  Tag tag;
  // The pointer's position relative to the view.
  Point point;
  SharedTouchEventEmitter eventEmitter;
  // The pointer events the view listens to.
  ViewEvents events;
};

// Sends React Native the pointer events of a mouse moving over a surface:
// pointerenter and pointerleave, which drive Pressable's onHoverIn and
// onHoverOut, and pointerover, pointerout and pointermove. Follows Android's
// JSPointerDispatcher: enter and leave go to each view the pointer enters or
// leaves, if it or an ancestor listens.
class SurfacePointerHandler {
 public:
  // Finds the views under a point of the surface, from the deepest to the
  // surface's root.
  using FindPointerTargets =
      std::function<std::vector<PointerTarget>(Point point)>;

  SurfacePointerHandler(
      GtkWidget* surfaceView,
      FindPointerTargets findPointerTargets);
  ~SurfacePointerHandler();

  SurfacePointerHandler(const SurfacePointerHandler&) = delete;
  SurfacePointerHandler& operator=(const SurfacePointerHandler&) = delete;

  // Points are in the surface's coordinates. Also used to simulate input.
  void pointerMoved(Point point, GdkModifierType state);
  void pointerLeft();

 private:
  void updateHitPath(std::vector<PointerTarget> hitPath, Point point);
  PointerEvent pointerEvent(const PointerTarget& target, Point point) const;

  GtkEventController* controller_;
  FindPointerTargets findPointerTargets_;
  // The views under the pointer, from the deepest to the root.
  std::vector<PointerTarget> lastHitPath_;
  GdkModifierType state_{};
};

} // namespace rngtk
