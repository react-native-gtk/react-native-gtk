#pragma once

#include "input/SurfaceTouchHandler.h"

#include <gtk/gtk.h>
#include <react/renderer/components/view/TouchEventEmitter.h>

#include <functional>
#include <optional>

namespace rngtk {

// What moves a pointer.
enum class PointerKind { Mouse, Pen, Touch };

// Sends React Native the pointer events of a surface, as iOS does
// (RCTSurfacePointerHandler.mm):
// - pointerdown, pointerup and pointercancel for presses of any mouse
//   button, a pen or a finger, and click when the primary button or the
//   finger is released over the view it pressed, or one of its ancestors;
// - pointermove to the view under the pointer, hovering or pressed;
// - pointerleave when a mouse or pen leaves the surface.
// React Native derives pointerenter, pointerleave, pointerover and
// pointerout from them (PointerEventsProcessor), which drive Pressable's
// onHoverIn and onHoverOut, and retargets them to a view that captures the
// pointer.
class SurfacePointerHandler {
 public:
  // Finds the view under a point of the surface, as for touches.
  using FindTarget = SurfaceTouchHandler::FindTouchTarget;
  // Whether the view `tag` is `ancestor` or inside it.
  using IsViewInside = std::function<
      bool(facebook::react::Tag tag, facebook::react::Tag ancestor)>;

  // Takes presses together with `touchHandler`, as iOS's touch and pointer
  // handlers both recognize them.
  SurfacePointerHandler(
      GtkWidget* surfaceView,
      SurfaceTouchHandler& touchHandler,
      FindTarget findTarget,
      IsViewInside isViewInside);
  ~SurfacePointerHandler();

  SurfacePointerHandler(const SurfacePointerHandler&) = delete;
  SurfacePointerHandler& operator=(const SurfacePointerHandler&) = delete;

  // Points are in the surface's coordinates, and `state` is GDK's, of the
  // event. Also used to simulate input.
  void pointerMoved(
      facebook::react::Point point,
      GdkModifierType state,
      PointerKind kind);
  void pointerLeft();
  // `button` is GDK's. `state` holds the buttons already held.
  void pointerPressed(
      facebook::react::Point point,
      guint button,
      GdkModifierType state,
      PointerKind kind);
  // A finger's move, which is no motion event.
  void touchMoved(facebook::react::Point point);
  void pointerReleased(facebook::react::Point point, GdkModifierType state);
  void pointerCancelled();

 private:
  // A pointer from when it is pressed until it is released.
  struct Press {
    PointerKind kind;
    guint button;
    // The view it pressed.
    facebook::react::Tag initialTag;
    // Where its last event went, and where it was then.
    TouchTarget lastTarget;
    facebook::react::Point lastPoint;
    GdkModifierType state;
  };

  facebook::react::PointerEvent pointerEvent(
      PointerKind kind,
      facebook::react::Point point,
      const TouchTarget& target,
      GdkModifierType state,
      int button,
      int buttons) const;

  GtkEventController* motion_;
  GtkGesture* gesture_;
  FindTarget findTarget_;
  IsViewInside isViewInside_;
  // Where the last hovering event went, and the pointer's position and kind
  // then.
  std::optional<TouchTarget> lastTarget_;
  facebook::react::Point lastPoint_;
  PointerKind lastKind_{PointerKind::Mouse};
  GdkModifierType state_{};
  std::optional<Press> press_;
};

} // namespace rngtk
