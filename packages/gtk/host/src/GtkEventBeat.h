#pragma once

#include <react/renderer/core/EventBeat.h>
#include <react/utils/RunLoopObserver.h>

#include <memory>

namespace rngtk {

// Delivers a React instance's events to JavaScript on each iteration of the
// main loop, before it waits, as iOS's AppleEventBeat does on its run loop.
class GtkEventBeat : public facebook::react::EventBeat,
                     public facebook::react::RunLoopObserver::Delegate {
 public:
  GtkEventBeat(
      std::shared_ptr<OwnerBox> ownerBox,
      std::unique_ptr<const facebook::react::RunLoopObserver> mainLoopObserver,
      facebook::react::RuntimeScheduler& runtimeScheduler);

  void activityDidChange(
      const facebook::react::RunLoopObserver::Delegate* delegate,
      facebook::react::RunLoopObserver::Activity activity)
      const noexcept override;

 private:
  std::unique_ptr<const facebook::react::RunLoopObserver> mainLoopObserver_;
};

} // namespace rngtk
