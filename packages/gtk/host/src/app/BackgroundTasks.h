#pragma once

#include <ReactCommon/CallInvoker.h>

#include <functional>
#include <memory>

namespace rngtk {

// Waits for the app's work before it ends: calls `ended` once the JavaScript
// `jsInvoker` calls is idle and no background task
// (rngtk/BackgroundTask.h) runs, or after 30 seconds, as iOS gives its
// background tasks, whichever comes first. Destroying it first drops
// `ended`. Main thread.
class BackgroundTasksWait {
 public:
  BackgroundTasksWait(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::function<void()> ended);
  ~BackgroundTasksWait();
  BackgroundTasksWait(const BackgroundTasksWait&) = delete;
  BackgroundTasksWait& operator=(const BackgroundTasksWait&) = delete;

  struct Waiting;

 private:
  std::shared_ptr<Waiting> waiting_;
};

} // namespace rngtk
