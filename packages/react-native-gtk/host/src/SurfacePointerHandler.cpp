#include "SurfacePointerHandler.h"

#include <react/timing/primitives.h>

#include <algorithm>

namespace rngtk {

namespace {

using Offset = ViewEvents::Offset;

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

bool isListening(const PointerTarget& target, Offset event) {
  return target.events[event];
}

bool isAnyoneListeningForBubblingEvent(
    const std::vector<PointerTarget>& hitPath,
    Offset event,
    Offset captureEvent) {
  return std::any_of(hitPath.begin(), hitPath.end(), [&](const auto& target) {
    return isListening(target, event) || isListening(target, captureEvent);
  });
}

// The views of `targets` (from the deepest to the root) that get an enter or
// leave event: those that listen, and those below an ancestor listening to
// the capture phase, or all when `forceDispatch` is set.
std::vector<PointerTarget> filterByShouldDispatch(
    const std::vector<PointerTarget>& targets,
    Offset event,
    Offset captureEvent,
    bool forceDispatch) {
  if (forceDispatch) {
    return targets;
  }
  std::vector<PointerTarget> dispatchable;
  bool ancestorListening = false;
  for (auto target = targets.rbegin(); target != targets.rend(); ++target) {
    if (ancestorListening || isListening(*target, event) ||
        isListening(*target, captureEvent)) {
      dispatchable.insert(dispatchable.begin(), *target);
    }
    if (isListening(*target, captureEvent)) {
      ancestorListening = true;
    }
  }
  return dispatchable;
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
    FindPointerTargets findPointerTargets)
    : controller_(gtk_event_controller_motion_new()),
      findPointerTargets_(std::move(findPointerTargets)) {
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
  auto hitPath = findPointerTargets_(point);
  updateHitPath(hitPath, point);
  if (!hitPath.empty() &&
      isAnyoneListeningForBubblingEvent(
          hitPath, Offset::PointerMove, Offset::PointerMoveCapture)) {
    const auto& target = hitPath.front();
    if (target.eventEmitter) {
      target.eventEmitter->onPointerMove(pointerEvent(target, point));
    }
  }
}

void SurfacePointerHandler::pointerLeft() {
  updateHitPath({}, Point{});
}

void SurfacePointerHandler::updateHitPath(
    std::vector<PointerTarget> hitPath,
    Point point) {
  // How many views, from the root, stay under the pointer. Views listening
  // to the capture phase there make every view entered or left below them
  // get the event.
  size_t shared = 0;
  bool sharedListeningToEnter = false;
  bool sharedListeningToLeave = false;
  while (shared < hitPath.size() && shared < lastHitPath_.size() &&
         hitPath[hitPath.size() - 1 - shared].tag ==
             lastHitPath_[lastHitPath_.size() - 1 - shared].tag) {
    const auto& target = hitPath[hitPath.size() - 1 - shared];
    sharedListeningToEnter |= isListening(target, Offset::PointerEnterCapture);
    sharedListeningToLeave |= isListening(target, Offset::PointerLeaveCapture);
    ++shared;
  }
  if (shared == std::max(hitPath.size(), lastHitPath_.size())) {
    return;
  }

  if (!lastHitPath_.empty()) {
    const auto& lastTarget = lastHitPath_.front();
    if (lastTarget.eventEmitter &&
        isAnyoneListeningForBubblingEvent(
            lastHitPath_, Offset::PointerOut, Offset::PointerOutCapture)) {
      lastTarget.eventEmitter->onPointerOut(pointerEvent(lastTarget, point));
    }
    // From the deepest view out.
    const std::vector<PointerTarget> left(
        lastHitPath_.begin(), lastHitPath_.end() - static_cast<long>(shared));
    for (const auto& target : filterByShouldDispatch(
             left,
             Offset::PointerLeave,
             Offset::PointerLeaveCapture,
             sharedListeningToLeave)) {
      if (target.eventEmitter) {
        target.eventEmitter->onPointerLeave(pointerEvent(target, point));
      }
    }
  }

  if (!hitPath.empty()) {
    const auto& target = hitPath.front();
    if (target.eventEmitter &&
        isAnyoneListeningForBubblingEvent(
            hitPath, Offset::PointerOver, Offset::PointerOverCapture)) {
      target.eventEmitter->onPointerOver(pointerEvent(target, point));
    }
    const std::vector<PointerTarget> entered(
        hitPath.begin(), hitPath.end() - static_cast<long>(shared));
    auto enterTargets = filterByShouldDispatch(
        entered,
        Offset::PointerEnter,
        Offset::PointerEnterCapture,
        sharedListeningToEnter);
    // From the outermost view in.
    for (auto target = enterTargets.rbegin(); target != enterTargets.rend();
         ++target) {
      if (target->eventEmitter) {
        target->eventEmitter->onPointerEnter(pointerEvent(*target, point));
      }
    }
  }

  lastHitPath_ = std::move(hitPath);
}

PointerEvent SurfacePointerHandler::pointerEvent(
    const PointerTarget& target,
    Point point) const {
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
