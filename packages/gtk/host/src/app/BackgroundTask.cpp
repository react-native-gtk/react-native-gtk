#include <rngtk/BackgroundTask.h>

#include "app/BackgroundTasks.h"

#include <gio/gio.h>
#include <rngtk/MainThread.h>

#include <utility>
#include <vector>

namespace rngtk {

struct BackgroundTasksWait::Waiting {
  explicit Waiting(std::function<void()> ended) : ended(std::move(ended)) {}
  Waiting(const Waiting&) = delete;
  Waiting& operator=(const Waiting&) = delete;
  ~Waiting() {
    if (timeout != 0) {
      g_source_remove(timeout);
    }
  }

  // Calls `ended`, once, which may destroy the wait.
  void end() {
    if (timeout != 0) {
      g_source_remove(std::exchange(timeout, 0));
    }
    if (auto call = std::exchange(ended, nullptr)) {
      call();
    }
  }

  std::function<void()> ended;
  guint timeout{0};
};

namespace {

// How long the app waits for its background tasks, at most.
constexpr guint kWaitSeconds = 30;

// The background tasks that run, and what waits for them to end. Main thread.
struct Tasks {
  int running{0};
  std::vector<std::weak_ptr<BackgroundTasksWait::Waiting>> waiting;
};

// Never destroyed, as a task may end as the process exits.
Tasks& tasks() {
  static auto* tasks = new Tasks();
  return *tasks;
}

void begin() {
  ++tasks().running;
}

void end() {
  if (--tasks().running > 0) {
    return;
  }
  for (const auto& weakWaiting : std::exchange(tasks().waiting, {})) {
    if (auto waiting = weakWaiting.lock()) {
      waiting->end();
    }
  }
}

// Ends a task on the main thread, as it is destroyed.
struct End {
  End() = default;
  End(const End&) = delete;
  End& operator=(const End&) = delete;
  ~End() {
    runOnMainThread(end);
  }
};

} // namespace

class BackgroundTask::Task {
 public:
  explicit Task(std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : jsInvoker_(std::move(jsInvoker)) {
    runOnMainThread(begin);
  }
  Task(const Task&) = delete;
  Task& operator=(const Task&) = delete;

  // Ends once JavaScript is idle, having run what was queued before and what
  // that queued in turn, such as the renders its state updates cause, at its
  // scheduler's lowest priority; or once the scheduler drops the call, as when
  // its instance goes, which destroys what the call holds.
  ~Task() {
    auto end = std::make_shared<End>();
    if (jsInvoker_) {
      jsInvoker_->invokeAsync(
          facebook::react::SchedulerPriority::IdlePriority,
          [end = std::move(end)](facebook::jsi::Runtime& /*rt*/) {});
    }
  }

 private:
  std::shared_ptr<facebook::react::CallInvoker> jsInvoker_;
};

BackgroundTask::BackgroundTask(
    std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
    : task_(std::make_shared<Task>(std::move(jsInvoker))) {}

BackgroundTasksWait::BackgroundTasksWait(
    std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
    std::function<void()> ended)
    : waiting_(std::make_shared<Waiting>(std::move(ended))) {
  waiting_->timeout = g_timeout_add_seconds_once(
      kWaitSeconds,
      [](gpointer waiting) {
        static_cast<Waiting*>(waiting)->timeout = 0;
        static_cast<Waiting*>(waiting)->end();
      },
      waiting_.get());
  tasks().waiting.push_back(waiting_);
  // One more task, which begins at once, on the main thread, and ends once
  // JavaScript is idle.
  BackgroundTask{std::move(jsInvoker)};
}

BackgroundTasksWait::~BackgroundTasksWait() = default;

} // namespace rngtk
