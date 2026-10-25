#pragma once

#include <glib.h>
#include <react/utils/RunLoopObserver.h>

namespace rngtk {

using namespace facebook::react;

// Observes the main thread's main loop, as iOS's PlatformRunLoopObserver
// observes its main run loop: GLib prepares its sources before it waits for
// events, so the observer's source sees each iteration before it waits. It
// observes only that activity, BeforeWaiting. Its owner must keep it alive.
class MainLoopObserver : public RunLoopObserver {
 public:
  MainLoopObserver(Activity activities, const WeakOwner& owner);
  ~MainLoopObserver() noexcept override;
  MainLoopObserver(const MainLoopObserver&) = delete;
  MainLoopObserver& operator=(const MainLoopObserver&) = delete;

  bool isOnRunLoopThread() const noexcept override;

 private:
  void startObserving() const noexcept override;
  void stopObserving() const noexcept override;

  static gboolean prepare(GSource* source, gint* timeout);

  // The attached source while observing, or null.
  mutable GSource* source_{nullptr};
};

} // namespace rngtk
