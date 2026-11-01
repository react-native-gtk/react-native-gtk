#include "input/SurfaceTouchHandler.h"

#include <React/Timing.h>

namespace rngtk {

using namespace facebook::react;

namespace {

void onDragBegin(
    GtkGestureDrag* gesture,
    double x,
    double y,
    gpointer handler) {
  // Leaves the press to GTK's widgets, which take it by claiming it, as a
  // header bar does to drag the window: the touch is then cancelled, as a
  // native view intercepting it cancels it on Android.
  static_cast<SurfaceTouchHandler*>(handler)->touchBegan(
      Point{.x = static_cast<Float>(x), .y = static_cast<Float>(y)});
}

Point currentDragPoint(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY) {
  double startX = 0;
  double startY = 0;
  gtk_gesture_drag_get_start_point(gesture, &startX, &startY);
  return Point{
      .x = static_cast<Float>(startX + offsetX),
      .y = static_cast<Float>(startY + offsetY)};
}

void onDragUpdate(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY,
    gpointer handler) {
  static_cast<SurfaceTouchHandler*>(handler)->touchMoved(
      currentDragPoint(gesture, offsetX, offsetY));
}

void onDragEnd(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY,
    gpointer handler) {
  auto* touchHandler = static_cast<SurfaceTouchHandler*>(handler);
  // A widget under the press claimed it. GTK denies this gesture then, which
  // ends it, rather than cancelling it, as it ran before that widget's.
  if (gtk_gesture_get_sequence_state(
          GTK_GESTURE(gesture),
          gtk_gesture_single_get_current_sequence(
              GTK_GESTURE_SINGLE(gesture))) == GTK_EVENT_SEQUENCE_DENIED) {
    touchHandler->touchCancelled();
    return;
  }
  touchHandler->touchEnded(currentDragPoint(gesture, offsetX, offsetY));
}

void onCancel(
    GtkGesture* /*gesture*/,
    GdkEventSequence* /*sequence*/,
    gpointer handler) {
  static_cast<SurfaceTouchHandler*>(handler)->touchCancelled();
}

} // namespace

SurfaceTouchHandler::SurfaceTouchHandler(
    GtkWidget* surfaceView,
    FindTouchTarget findTouchTarget)
    : gesture_(gtk_gesture_drag_new()),
      findTouchTarget_(std::move(findTouchTarget)) {
  gtk_gesture_single_set_button(
      GTK_GESTURE_SINGLE(gesture_), GDK_BUTTON_PRIMARY);
  g_signal_connect(gesture_, "drag-begin", G_CALLBACK(onDragBegin), this);
  g_signal_connect(gesture_, "drag-update", G_CALLBACK(onDragUpdate), this);
  g_signal_connect(gesture_, "drag-end", G_CALLBACK(onDragEnd), this);
  g_signal_connect(gesture_, "cancel", G_CALLBACK(onCancel), this);
  // Before the widgets under the press, as a root view sees touches first on
  // Android and iOS: some, such as AdwNavigationView, consume a press none of
  // their gestures take. One that takes it cancels this gesture.
  gtk_event_controller_set_propagation_phase(
      GTK_EVENT_CONTROLLER(gesture_), GTK_PHASE_CAPTURE);
  // The widget owns the gesture; this only keeps a pointer to disconnect.
  g_object_add_weak_pointer(
      G_OBJECT(gesture_), reinterpret_cast<gpointer*>(&gesture_));
  gtk_widget_add_controller(surfaceView, GTK_EVENT_CONTROLLER(gesture_));
}

SurfaceTouchHandler::~SurfaceTouchHandler() {
  if (gesture_ != nullptr) {
    g_signal_handlers_disconnect_by_data(gesture_, this);
    g_object_remove_weak_pointer(
        G_OBJECT(gesture_), reinterpret_cast<gpointer*>(&gesture_));
  }
}

void SurfaceTouchHandler::touchBegan(Point point) {
  if (activeTouch_) {
    touchCancelled();
  }
  auto target = findTouchTarget_(point);
  if (!target || !target->eventEmitter) {
    return;
  }
  activeTouch_ = ActiveTouch{
      .touch = Touch{.identifier = 0, .target = target->tag},
      .eventEmitter = target->eventEmitter,
      .targetOrigin = point - target->point};
  updateTouch(point);
  dispatch(&TouchEventEmitter::onTouchStart, /*ended=*/false);
}

void SurfaceTouchHandler::touchMoved(Point point) {
  if (!activeTouch_) {
    return;
  }
  updateTouch(point);
  dispatch(&TouchEventEmitter::onTouchMove, /*ended=*/false);
}

void SurfaceTouchHandler::touchEnded(Point point) {
  if (!activeTouch_) {
    return;
  }
  updateTouch(point);
  dispatch(&TouchEventEmitter::onTouchEnd, /*ended=*/true);
  activeTouch_.reset();
}

void SurfaceTouchHandler::touchCancelled() {
  if (!activeTouch_) {
    return;
  }
  dispatch(&TouchEventEmitter::onTouchCancel, /*ended=*/true);
  activeTouch_.reset();
}

void SurfaceTouchHandler::updateTouch(Point point) {
  auto& touch = activeTouch_->touch;
  touch.pagePoint = point;
  touch.offsetPoint = point - activeTouch_->targetOrigin;
  // Wayland does not tell windows where they are on the screen.
  touch.screenPoint = point;
  // The clock JavaScript's performance.now() uses.
  touch.timeStamp = HighResTimeStamp::now();
  touch.timestamp =
      static_cast<Float>(touch.timeStamp.toDOMHighResTimeStamp() / 1000);
}

void SurfaceTouchHandler::dispatch(
    void (TouchEventEmitter::*onTouch)(TouchEvent) const,
    bool ended) {
  // As on iOS: a touch that ends leaves `touches`, but is still among the
  // changed touches and its target's touches.
  TouchEvent event;
  event.changedTouches.insert(activeTouch_->touch);
  event.targetTouches.insert(activeTouch_->touch);
  if (!ended) {
    event.touches.insert(activeTouch_->touch);
  }
  (activeTouch_->eventEmitter.get()->*onTouch)(std::move(event));
}

} // namespace rngtk
