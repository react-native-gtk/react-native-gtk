#pragma once

#include <react/runtime/PlatformTimerRegistry.h>
#include <react/runtime/TimerManager.h>

#include <glib.h>

#include <cstdint>
#include <memory>
#include <optional>
#include <unordered_map>

namespace rngtk {

// Runs JavaScript's timers, setTimeout and setInterval, as GLib timeouts on
// the main loop, as Android runs them on its UI thread. React Native creates
// and deletes timers on its JavaScript thread; a timer that fires calls its
// callback there, through the timer manager.
class TimerRegistry : public facebook::react::PlatformTimerRegistry {
 public:
  TimerRegistry();
  ~TimerRegistry() noexcept override;
  TimerRegistry(const TimerRegistry&) = delete;
  TimerRegistry& operator=(const TimerRegistry&) = delete;

  void createTimer(uint32_t timerId, double delayMs) override;
  void createRecurringTimer(uint32_t timerId, double delayMs) override;
  void deleteTimer(uint32_t timerId) override;
  void quit() override;
  void setTimerManager(
      std::weak_ptr<facebook::react::TimerManager> timerManager) override;

  // When the next timer fires, on the monotonic clock
  // (g_get_monotonic_time), or nothing if none waits. Main thread only.
  std::optional<gint64> nextFireTime() const;

  // What the main loop's timeouts work with. Main thread only.
  struct Timers {
    std::weak_ptr<facebook::react::TimerManager> timerManager;
    // The GLib source of each timer that has yet to fire, by ID.
    std::unordered_map<uint32_t, guint> sources;
  };

 private:
  void addTimer(uint32_t timerId, double delayMs, bool repeats);

  // Shared with the tasks that change it on the main thread.
  std::shared_ptr<Timers> timers_;
};

} // namespace rngtk
