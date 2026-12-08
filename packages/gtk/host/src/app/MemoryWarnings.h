#pragma once

#include <gio/gio.h>

#include <memory>
#include <mutex>
#include <vector>

namespace rngtk {

// The system's warnings that memory is low, as GLib's memory monitor gives
// them (low-memory-monitor, or its portal in a sandbox), which the host
// handles as iOS handles its memory warnings: each of them, whatever its
// level, as each asks the app to free what it can.
class MemoryWarnings {
 public:
  // Where the host's context container holds them, as a
  // std::shared_ptr<const MemoryWarnings>.
  static constexpr char kContextContainerKey[] = "RNGtkMemoryWarnings";

  class Observer {
   public:
    virtual ~Observer() = default;
    // Memory is low. On the main thread.
    virtual void memoryWarning() = 0;
  };

  // On the main thread, which the warnings come on.
  MemoryWarnings();
  ~MemoryWarnings();

  MemoryWarnings(const MemoryWarnings&) = delete;
  MemoryWarnings& operator=(const MemoryWarnings&) = delete;

  // Held weakly, so an observer goes when its owner lets it go. Any thread.
  void addObserver(std::weak_ptr<Observer> observer) const;

 private:
  static void onLowMemoryWarning(
      GMemoryMonitor* monitor,
      GMemoryMonitorWarningLevel level,
      gpointer self);

  GMemoryMonitor* monitor_;
  mutable std::mutex mutex_;
  mutable std::vector<std::weak_ptr<Observer>> observers_;
};

} // namespace rngtk
