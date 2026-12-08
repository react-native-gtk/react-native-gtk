#include "app/MemoryWarnings.h"

#include <vector>

namespace rngtk {

MemoryWarnings::MemoryWarnings() : monitor_(g_memory_monitor_dup_default()) {
  g_signal_connect(
      monitor_,
      "low-memory-warning",
      G_CALLBACK(onLowMemoryWarning),
      this);
}

MemoryWarnings::~MemoryWarnings() {
  g_signal_handlers_disconnect_by_data(monitor_, this);
  g_clear_object(&monitor_);
}

void MemoryWarnings::addObserver(std::weak_ptr<Observer> observer) const {
  std::scoped_lock lock(mutex_);
  std::erase_if(
      observers_, [](const auto& existing) { return existing.expired(); });
  observers_.push_back(std::move(observer));
}

void MemoryWarnings::onLowMemoryWarning(
    GMemoryMonitor* /*monitor*/,
    GMemoryMonitorWarningLevel /*level*/,
    gpointer self) {
  std::vector<std::shared_ptr<Observer>> observers;
  {
    auto* warnings = static_cast<MemoryWarnings*>(self);
    std::scoped_lock lock(warnings->mutex_);
    for (const auto& observer : warnings->observers_) {
      if (auto strongObserver = observer.lock()) {
        observers.push_back(std::move(strongObserver));
      }
    }
  }
  for (const auto& observer : observers) {
    observer->memoryWarning();
  }
}

} // namespace rngtk
