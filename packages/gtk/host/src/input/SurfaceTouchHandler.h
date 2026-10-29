#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/TouchEventEmitter.h>

#include <functional>
#include <optional>

namespace rngtk {

// The view a touch or the pointer goes to.
struct TouchTarget {
  facebook::react::Tag tag;
  // The position relative to the view.
  facebook::react::Point point;
  // Where its events go: the view's event emitter, or that of a part of it,
  // such as a nested Text in a paragraph.
  facebook::react::SharedTouchEventEmitter eventEmitter;
};

// Turns presses on a surface into React Native touch events, which drive
// the responder system behind Pressable and other touchables. Handles the
// primary mouse button and single-finger touches.
class SurfaceTouchHandler {
 public:
  // Finds the view under a point of the surface.
  using FindTouchTarget =
      std::function<std::optional<TouchTarget>(facebook::react::Point)>;

  SurfaceTouchHandler(GtkWidget* surfaceView, FindTouchTarget findTouchTarget);
  ~SurfaceTouchHandler();

  SurfaceTouchHandler(const SurfaceTouchHandler&) = delete;
  SurfaceTouchHandler& operator=(const SurfaceTouchHandler&) = delete;

  // Points are in the surface's coordinates. Also used to simulate input.
  void touchBegan(facebook::react::Point point);
  void touchMoved(facebook::react::Point point);
  void touchEnded(facebook::react::Point point);
  void touchCancelled();

  // The gesture that takes presses on the surface.
  GtkGesture* gesture() const {
    return gesture_;
  }

 private:
  struct ActiveTouch {
    facebook::react::Touch touch;
    facebook::react::SharedTouchEventEmitter eventEmitter;
    // Where the target view was when the touch began, in the surface's
    // coordinates.
    facebook::react::Point targetOrigin;
  };

  void updateTouch(facebook::react::Point point);
  void dispatch(
      void (facebook::react::TouchEventEmitter::*onTouch)(
          facebook::react::TouchEvent) const,
      bool ended);

  GtkGesture* gesture_;
  FindTouchTarget findTouchTarget_;
  std::optional<ActiveTouch> activeTouch_;
};

} // namespace rngtk
