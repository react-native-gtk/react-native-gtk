#include "input/SurfacePointerHandler.h"

#include <React/Timing.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// The pointer IDs browsers give the mouse, and then a pen and a finger:
// GTK's gestures follow one of each.
constexpr int kMousePointerId = 1;
constexpr int kPenPointerId = 2;
constexpr int kTouchPointerId = 3;

// PointerEvent.button for no button: the pointer moved.
constexpr int kNoButton = -1;

PointerKind pointerKind(GdkDevice* device) {
  if (device == nullptr) {
    return PointerKind::Mouse;
  }
  switch (gdk_device_get_source(device)) {
    case GDK_SOURCE_PEN:
      return PointerKind::Pen;
    case GDK_SOURCE_TOUCHSCREEN:
      return PointerKind::Touch;
    default:
      return PointerKind::Mouse;
  }
}

// GDK's numbers for a mouse's back and forward buttons, which it has no
// names for.
constexpr guint kGdkButtonBack = 8;
constexpr guint kGdkButtonForward = 9;

// The PointerEvent.button of a GDK button, as browsers number them.
int buttonFromGdk(guint button) {
  switch (button) {
    case GDK_BUTTON_PRIMARY:
      return 0;
    case GDK_BUTTON_MIDDLE:
      return 1;
    case GDK_BUTTON_SECONDARY:
      return 2;
    case kGdkButtonBack:
      return 3;
    case kGdkButtonForward:
      return 4;
    default:
      return kNoButton;
  }
}

// The PointerEvent.buttons bit of a GDK button, which orders secondary
// before middle.
int buttonsBit(guint button) {
  switch (button) {
    case GDK_BUTTON_PRIMARY:
      return 1;
    case GDK_BUTTON_SECONDARY:
      return 2;
    case GDK_BUTTON_MIDDLE:
      return 4;
    case kGdkButtonBack:
      return 8;
    case kGdkButtonForward:
      return 16;
    default:
      return 0;
  }
}

// The buttons GDK's state holds, which has no bits for back and forward.
int buttonsFromState(GdkModifierType state) {
  return ((state & GDK_BUTTON1_MASK) != 0 ? 1 : 0) |
      ((state & GDK_BUTTON3_MASK) != 0 ? 2 : 0) |
      ((state & GDK_BUTTON2_MASK) != 0 ? 4 : 0);
}

int pointerId(PointerKind kind) {
  switch (kind) {
    case PointerKind::Mouse:
      return kMousePointerId;
    case PointerKind::Pen:
      return kPenPointerId;
    case PointerKind::Touch:
      return kTouchPointerId;
  }
  return kMousePointerId;
}

const char* pointerType(PointerKind kind) {
  switch (kind) {
    case PointerKind::Mouse:
      return "mouse";
    case PointerKind::Pen:
      return "pen";
    case PointerKind::Touch:
      return "touch";
  }
  return "mouse";
}

Point pointFrom(double x, double y) {
  return Point{.x = static_cast<Float>(x), .y = static_cast<Float>(y)};
}

void onMotion(
    GtkEventControllerMotion* controller,
    double x,
    double y,
    gpointer handler) {
  auto* eventController = GTK_EVENT_CONTROLLER(controller);
  const PointerKind kind = pointerKind(
      gtk_event_controller_get_current_event_device(eventController));
  // A finger only moves while pressed, which the gesture follows.
  if (kind == PointerKind::Touch) {
    return;
  }
  static_cast<SurfacePointerHandler*>(handler)->pointerMoved(
      pointFrom(x, y),
      gtk_event_controller_get_current_event_state(eventController),
      kind);
}

void onLeave(GtkEventControllerMotion* /*controller*/, gpointer handler) {
  static_cast<SurfacePointerHandler*>(handler)->pointerLeft();
}

Point currentDragPoint(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY) {
  double startX = 0;
  double startY = 0;
  gtk_gesture_drag_get_start_point(gesture, &startX, &startY);
  return pointFrom(startX + offsetX, startY + offsetY);
}

void onDragBegin(
    GtkGestureDrag* gesture,
    double x,
    double y,
    gpointer handler) {
  // Leaves the press to GTK's widgets, as the touch handler's gesture does.
  static_cast<SurfacePointerHandler*>(handler)->pointerPressed(
      pointFrom(x, y),
      gtk_gesture_single_get_current_button(GTK_GESTURE_SINGLE(gesture)),
      gtk_event_controller_get_current_event_state(
          GTK_EVENT_CONTROLLER(gesture)),
      pointerKind(gtk_gesture_get_device(GTK_GESTURE(gesture))));
}

void onDragUpdate(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY,
    gpointer handler) {
  // A mouse's and a pen's motion events reach the motion controller too.
  if (pointerKind(gtk_gesture_get_device(GTK_GESTURE(gesture))) ==
      PointerKind::Touch) {
    static_cast<SurfacePointerHandler*>(handler)->touchMoved(
        currentDragPoint(gesture, offsetX, offsetY));
  }
}

void onDragEnd(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY,
    gpointer handler) {
  auto* pointerHandler = static_cast<SurfacePointerHandler*>(handler);
  // Denied, as a widget under the press claimed it: see the touch handler.
  if (gtk_gesture_get_sequence_state(
          GTK_GESTURE(gesture),
          gtk_gesture_single_get_current_sequence(
              GTK_GESTURE_SINGLE(gesture))) == GTK_EVENT_SEQUENCE_DENIED) {
    pointerHandler->pointerCancelled();
    return;
  }
  pointerHandler->pointerReleased(
      currentDragPoint(gesture, offsetX, offsetY),
      gtk_event_controller_get_current_event_state(
          GTK_EVENT_CONTROLLER(gesture)));
}

void onCancel(
    GtkGesture* /*gesture*/,
    GdkEventSequence* /*sequence*/,
    gpointer handler) {
  static_cast<SurfacePointerHandler*>(handler)->pointerCancelled();
}

} // namespace

SurfacePointerHandler::SurfacePointerHandler(
    GtkWidget* surfaceView,
    SurfaceTouchHandler& touchHandler,
    FindTarget findTarget,
    IsViewInside isViewInside)
    : motion_(gtk_event_controller_motion_new()),
      gesture_(gtk_gesture_drag_new()),
      findTarget_(std::move(findTarget)),
      isViewInside_(std::move(isViewInside)) {
  g_signal_connect(motion_, "enter", G_CALLBACK(onMotion), this);
  g_signal_connect(motion_, "motion", G_CALLBACK(onMotion), this);
  g_signal_connect(motion_, "leave", G_CALLBACK(onLeave), this);

  // Any button. GtkGestureSingle follows one: presses of others while it is
  // held are not reported.
  gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(gesture_), 0);
  g_signal_connect(gesture_, "drag-begin", G_CALLBACK(onDragBegin), this);
  g_signal_connect(gesture_, "drag-update", G_CALLBACK(onDragUpdate), this);
  g_signal_connect(gesture_, "drag-end", G_CALLBACK(onDragEnd), this);
  g_signal_connect(gesture_, "cancel", G_CALLBACK(onCancel), this);
  // In the same phase as the touch handler's gesture, for the same reason.
  gtk_event_controller_set_propagation_phase(
      GTK_EVENT_CONTROLLER(gesture_), GTK_PHASE_CAPTURE);

  // The widget owns the controllers; this only keeps pointers to disconnect.
  g_object_add_weak_pointer(
      G_OBJECT(motion_), reinterpret_cast<gpointer*>(&motion_));
  g_object_add_weak_pointer(
      G_OBJECT(gesture_), reinterpret_cast<gpointer*>(&gesture_));
  gtk_widget_add_controller(surfaceView, motion_);
  // Added after the touch handler's gesture, so it runs first: pointer
  // events come before touch events, as in browsers.
  gtk_widget_add_controller(surfaceView, GTK_EVENT_CONTROLLER(gesture_));
  gtk_gesture_group(touchHandler.gesture(), gesture_);
}

SurfacePointerHandler::~SurfacePointerHandler() {
  if (motion_ != nullptr) {
    g_signal_handlers_disconnect_by_data(motion_, this);
    g_object_remove_weak_pointer(
        G_OBJECT(motion_), reinterpret_cast<gpointer*>(&motion_));
  }
  if (gesture_ != nullptr) {
    g_signal_handlers_disconnect_by_data(gesture_, this);
    g_object_remove_weak_pointer(
        G_OBJECT(gesture_), reinterpret_cast<gpointer*>(&gesture_));
  }
}

void SurfacePointerHandler::pointerMoved(
    Point point,
    GdkModifierType state,
    PointerKind kind) {
  if (lastTarget_ && kind != lastKind_) {
    pointerLeft();
  }
  state_ = state;
  lastKind_ = kind;
  auto target = findTarget_(point);
  if (!target || !target->eventEmitter) {
    // Over no view React Native can send events to: as if the pointer left.
    pointerLeft();
    return;
  }
  target->eventEmitter->onPointerMove(pointerEvent(
      kind, point, *target, state, kNoButton, buttonsFromState(state)));
  lastTarget_ = std::move(target);
  lastPoint_ = point;
}

void SurfacePointerHandler::pointerLeft() {
  if (lastTarget_) {
    lastTarget_->eventEmitter->onPointerLeave(pointerEvent(
        lastKind_,
        lastPoint_,
        *lastTarget_,
        state_,
        kNoButton,
        buttonsFromState(state_)));
    lastTarget_.reset();
  }
}

void SurfacePointerHandler::pointerPressed(
    Point point,
    guint button,
    GdkModifierType state,
    PointerKind kind) {
  if (press_) {
    pointerCancelled();
  }
  auto target = findTarget_(point);
  if (!target || !target->eventEmitter) {
    return;
  }
  press_ = Press{
      .kind = kind,
      .button = button,
      .initialTag = target->tag,
      .lastTarget = *target,
      .lastPoint = point,
      .state = state};
  target->eventEmitter->onPointerDown(pointerEvent(
      kind,
      point,
      *target,
      state,
      buttonFromGdk(button),
      buttonsFromState(state) | buttonsBit(button)));
}

void SurfacePointerHandler::touchMoved(Point point) {
  if (!press_) {
    return;
  }
  auto target = findTarget_(point);
  if (!target || !target->eventEmitter) {
    return;
  }
  target->eventEmitter->onPointerMove(pointerEvent(
      press_->kind,
      point,
      *target,
      press_->state,
      kNoButton,
      buttonsBit(press_->button)));
  press_->lastTarget = std::move(*target);
  press_->lastPoint = point;
}

void SurfacePointerHandler::pointerReleased(
    Point point,
    GdkModifierType state) {
  if (!press_) {
    return;
  }
  const Press press = std::move(*press_);
  press_.reset();
  // Over no view, the event goes where the last one did: a pointer released
  // outside the surface.
  auto target = findTarget_(point);
  if (!target || !target->eventEmitter) {
    target = press.lastTarget;
  }
  const PointerEvent event = pointerEvent(
      press.kind,
      point,
      *target,
      state,
      buttonFromGdk(press.button),
      buttonsFromState(state) & ~buttonsBit(press.button));
  target->eventEmitter->onPointerUp(event);
  // Only over the view pressed, or an ancestor, as on iOS.
  if (press.button == GDK_BUTTON_PRIMARY &&
      isViewInside_(press.initialTag, target->tag)) {
    target->eventEmitter->onClick(event);
  }
}

void SurfacePointerHandler::pointerCancelled() {
  if (!press_) {
    return;
  }
  const Press press = std::move(*press_);
  press_.reset();
  press.lastTarget.eventEmitter->onPointerCancel(pointerEvent(
      press.kind,
      press.lastPoint,
      press.lastTarget,
      press.state,
      buttonFromGdk(press.button),
      0));
}

PointerEvent SurfacePointerHandler::pointerEvent(
    PointerKind kind,
    Point point,
    const TouchTarget& target,
    GdkModifierType state,
    int button,
    int buttons) const {
  PointerEvent event;
  event.pointerId = pointerId(kind);
  // As browsers report a pointer that has no pressure: half while a button
  // is held.
  event.pressure = buttons != 0 ? 0.5F : 0;
  event.pointerType = pointerType(kind);
  event.clientPoint = point;
  // Wayland does not tell windows where they are on the screen.
  event.screenPoint = point;
  event.offsetPoint = target.point;
  // GTK reports no contact size.
  event.width = 1;
  event.height = 1;
  event.tiltX = 0;
  event.tiltY = 0;
  event.detail = 0;
  event.buttons = buttons;
  event.tangentialPressure = 0;
  event.twist = 0;
  event.ctrlKey = (state & GDK_CONTROL_MASK) != 0;
  event.shiftKey = (state & GDK_SHIFT_MASK) != 0;
  event.altKey = (state & GDK_ALT_MASK) != 0;
  event.metaKey = (state & GDK_SUPER_MASK) != 0;
  // GTK's gestures follow one pointer of each kind.
  event.isPrimary = true;
  event.button = button;
  event.timeStamp = HighResTimeStamp::now();
  return event;
}

} // namespace rngtk
