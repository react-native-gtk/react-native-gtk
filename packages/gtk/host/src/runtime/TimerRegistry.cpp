#include "runtime/TimerRegistry.h"

#include "runtime/MainThread.h"

#include <algorithm>
#include <cmath>

namespace rngtk {

namespace {

struct Timer {
  std::weak_ptr<TimerRegistry::Timers> timers;
  uint32_t id;
  bool repeats;
};

gboolean fireTimer(gpointer data) {
  const auto& timer = *static_cast<Timer*>(data);
  auto timers = timer.timers.lock();
  if (!timers) {
    return G_SOURCE_REMOVE;
  }
  if (!timer.repeats) {
    timers->sources.erase(timer.id);
  }
  if (auto timerManager = timers->timerManager.lock()) {
    timerManager->callTimer(timer.id);
  }
  return timer.repeats ? G_SOURCE_CONTINUE : G_SOURCE_REMOVE;
}

void removeTimer(TimerRegistry::Timers& timers, uint32_t timerId) {
  if (auto source = timers.sources.find(timerId);
      source != timers.sources.end()) {
    g_source_remove(source->second);
    timers.sources.erase(source);
  }
}

} // namespace

TimerRegistry::TimerRegistry() : timers_(std::make_shared<Timers>()) {}

TimerRegistry::~TimerRegistry() noexcept {
  quit();
}

void TimerRegistry::createTimer(uint32_t timerId, double delayMs) {
  addTimer(timerId, delayMs, false);
}

void TimerRegistry::createRecurringTimer(uint32_t timerId, double delayMs) {
  addTimer(timerId, delayMs, true);
}

void TimerRegistry::deleteTimer(uint32_t timerId) {
  runOnMainThread([weakTimers = std::weak_ptr(timers_), timerId] {
    if (auto timers = weakTimers.lock()) {
      removeTimer(*timers, timerId);
    }
  });
}

void TimerRegistry::quit() {
  // Holds the timers until the main thread removes them, after the tasks
  // queued before.
  runOnMainThread([timers = timers_] {
    for (const auto& [timerId, source] : timers->sources) {
      g_source_remove(source);
    }
    timers->sources.clear();
  });
}

std::optional<gint64> TimerRegistry::nextFireTime() const {
  std::optional<gint64> next;
  for (const auto& [timerId, sourceId] : timers_->sources) {
    // A timeout's ready time is when it next fires.
    GSource* source = g_main_context_find_source_by_id(nullptr, sourceId);
    if (source == nullptr) {
      continue;
    }
    const gint64 readyTime = g_source_get_ready_time(source);
    if (readyTime >= 0 && (!next || readyTime < *next)) {
      next = readyTime;
    }
  }
  return next;
}

void TimerRegistry::setTimerManager(
    std::weak_ptr<facebook::react::TimerManager> timerManager) {
  runOnMainThread([weakTimers = std::weak_ptr(timers_),
                   timerManager = std::move(timerManager)] {
    if (auto timers = weakTimers.lock()) {
      timers->timerManager = timerManager;
    }
  });
}

void TimerRegistry::addTimer(uint32_t timerId, double delayMs, bool repeats) {
  runOnMainThread(
      [weakTimers = std::weak_ptr(timers_), timerId, delayMs, repeats] {
        auto timers = weakTimers.lock();
        if (!timers) {
          return;
        }
        removeTimer(*timers, timerId);
        // Never earlier than asked.
        const auto interval =
            static_cast<guint>(std::ceil(std::max(delayMs, 0.0)));
        timers->sources[timerId] = g_timeout_add_full(
            G_PRIORITY_DEFAULT,
            interval,
            fireTimer,
            new Timer{.timers = weakTimers, .id = timerId, .repeats = repeats},
            [](gpointer data) { delete static_cast<Timer*>(data); });
      });
}

} // namespace rngtk
