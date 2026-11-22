#pragma once

// Work the app finishes before it ends. Part of the host's public API,
// versioned with the platform.

#include <ReactCommon/CallInvoker.h>

#include <memory>

namespace rngtk {

// Work the app finishes before it may end, as its window closes or the
// session ends, as iOS's background tasks (beginBackgroundTask) are: the app,
// or the session, waits while any runs, for 30 seconds at most. A native
// module begins one, with its `jsInvoker`, as work JavaScript asked for
// starts, such as writing a file, and keeps it, or copies of it, until the
// work has settled its promise. It ends once every copy has gone and
// JavaScript is then idle, having run the promise's handlers, which may begin
// more. Any thread.
class BackgroundTask {
 public:
  explicit BackgroundTask(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);

 private:
  class Task;
  std::shared_ptr<Task> task_;
};

} // namespace rngtk
