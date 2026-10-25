#pragma once

#include <react/renderer/core/EventBeat.h>
#include <react/utils/RunLoopObserver.h>

#include <memory>

namespace rngtk {

using namespace facebook::react;

// Delivers a React instance's events to JavaScript on each iteration of the
// main loop, before it waits, as iOS's AppleEventBeat does on its run loop.
class GtkEventBeat : public EventBeat, public RunLoopObserver::Delegate {
 public:
  GtkEventBeat(
      std::shared_ptr<OwnerBox> ownerBox,
      std::unique_ptr<const RunLoopObserver> mainLoopObserver,
      RuntimeScheduler& runtimeScheduler);

  void activityDidChange(
      const RunLoopObserver::Delegate* delegate,
      RunLoopObserver::Activity activity) const noexcept override;

 private:
  std::unique_ptr<const RunLoopObserver> mainLoopObserver_;
};

} // namespace rngtk
