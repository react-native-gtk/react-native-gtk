#include "runtime/GtkEventBeat.h"

namespace rngtk {

using namespace facebook::react;

GtkEventBeat::GtkEventBeat(
    std::shared_ptr<OwnerBox> ownerBox,
    std::unique_ptr<const RunLoopObserver> mainLoopObserver,
    RuntimeScheduler& runtimeScheduler)
    : EventBeat(std::move(ownerBox), runtimeScheduler),
      mainLoopObserver_(std::move(mainLoopObserver)) {
  mainLoopObserver_->setDelegate(this);
  mainLoopObserver_->enable();
}

void GtkEventBeat::activityDidChange(
    const RunLoopObserver::Delegate* /*delegate*/,
    RunLoopObserver::Activity /*activity*/) const noexcept {
  induce();
}

} // namespace rngtk
