#include "input/SurfacePointerHandler.h"

#include <React/Timing.h>

namespace rngtk {

namespace {

// The pointer ID browsers give the mouse.
constexpr int kMousePointerId = 1;

void onMotion(
    GtkEventControllerMotion* controller,
    double x,
    double y,
    gpointer handler) {
  static_cast<SurfacePointerHandler*>(handler)->pointerMoved(
      Point{.x = static_cast<Float>(x), .y = static_cast<Float>(y)},
      gtk_event_controller_get_current_event_state(
          GTK_EVENT_CONTROLLER(controller)));
}

void onLeave(GtkEventControllerMotion* /*controller*/, gpointer handler) {
  static_cast<SurfacePointerHandler*>(handler)->pointerLeft();
}

int buttonsFromState(GdkModifierType state) {
  // In the order of PointerEvent.buttons: primary, secondary, middle.
  return ((state & GDK_BUTTON1_MASK) != 0 ? 1 : 0) |
      ((state & GDK_BUTTON3_MASK) != 0 ? 2 : 0) |
      ((state & GDK_BUTTON2_MASK) != 0 ? 4 : 0);
}

} // namespace

SurfacePointerHandler::SurfacePointerHandler(
    GtkWidget* surfaceView,
    FindTarget findTarget)
    : controller_(gtk_event_controller_motion_new()),
      findTarget_(std::move(findTarget)) {
  g_signal_connect(controller_, "enter", G_CALLBACK(onMotion), this);
  g_signal_connect(controller_, "motion", G_CALLBACK(onMotion), this);
  g_signal_connect(controller_, "leave", G_CALLBACK(onLeave), this);
  // The widget owns the controller; this only keeps a pointer to disconnect.
  g_object_add_weak_pointer(
      G_OBJECT(controller_), reinterpret_cast<gpointer*>(&controller_));
  gtk_widget_add_controller(surfaceView, controller_);
}

SurfacePointerHandler::~SurfacePointerHandler() {
  if (controller_ != nullptr) {
    g_signal_handlers_disconnect_by_data(controller_, this);
    g_object_remove_weak_pointer(
        G_OBJECT(controller_), reinterpret_cast<gpointer*>(&controller_));
  }
}

void SurfacePointerHandler::pointerMoved(Point point, GdkModifierType state) {
  state_ = state;
  auto target = findTarget_(point);
  if (!target || !target->eventEmitter) {
    // Over no view React Native can send events to: as if the pointer left.
    pointerLeft();
    return;
  }
  target->eventEmitter->onPointerMove(pointerEvent(point, *target));
  lastTarget_ = std::move(target);
  lastPoint_ = point;
}

void SurfacePointerHandler::pointerLeft() {
  if (lastTarget_) {
    lastTarget_->eventEmitter->onPointerLeave(
        pointerEvent(lastPoint_, *lastTarget_));
    lastTarget_.reset();
  }
}

PointerEvent SurfacePointerHandler::pointerEvent(
    Point point,
    const TouchTarget& target) const {
  PointerEvent event;
  event.pointerId = kMousePointerId;
  event.pressure = buttonsFromState(state_) != 0 ? 0.5F : 0;
  event.pointerType = "mouse";
  event.clientPoint = point;
  // Wayland does not tell windows where they are on the screen.
  event.screenPoint = point;
  event.offsetPoint = target.point;
  event.width = 1;
  event.height = 1;
  event.tiltX = 0;
  event.tiltY = 0;
  event.detail = 0;
  event.buttons = buttonsFromState(state_);
  event.tangentialPressure = 0;
  event.twist = 0;
  event.ctrlKey = (state_ & GDK_CONTROL_MASK) != 0;
  event.shiftKey = (state_ & GDK_SHIFT_MASK) != 0;
  event.altKey = (state_ & GDK_ALT_MASK) != 0;
  event.metaKey = (state_ & GDK_SUPER_MASK) != 0;
  event.isPrimary = true;
  // No button changed: the pointer moved.
  event.button = -1;
  event.timeStamp = HighResTimeStamp::now();
  return event;
}

} // namespace rngtk
