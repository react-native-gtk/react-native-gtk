#include "app/WindowState.h"

namespace rngtk {

WindowState::Metrics WindowState::metrics() const {
  std::scoped_lock lock(mutex_);
  return metrics_;
}

WindowState::Activity WindowState::activity() const {
  std::scoped_lock lock(mutex_);
  return activity_;
}

WindowState::Placement WindowState::placement() const {
  std::scoped_lock lock(mutex_);
  return placement_;
}

WindowState::ColorScheme WindowState::colorScheme() const {
  std::scoped_lock lock(mutex_);
  return colorScheme_;
}

WindowState::Accessibility WindowState::accessibility() const {
  std::scoped_lock lock(mutex_);
  return accessibility_;
}

facebook::react::Size WindowState::scrollbars() const {
  std::scoped_lock lock(mutex_);
  return scrollbars_;
}

void WindowState::setMetrics(const Metrics& metrics) {
  {
    std::scoped_lock lock(mutex_);
    if (metrics_ == metrics) {
      return;
    }
    metrics_ = metrics;
  }
  notify();
}

void WindowState::setActivity(Activity activity) {
  {
    std::scoped_lock lock(mutex_);
    if (activity_ == activity) {
      return;
    }
    activity_ = activity;
  }
  notify();
}

void WindowState::setPlacement(Placement placement) {
  {
    std::scoped_lock lock(mutex_);
    if (placement_ == placement) {
      return;
    }
    placement_ = placement;
  }
  notify();
}

void WindowState::setColorScheme(ColorScheme colorScheme) {
  {
    std::scoped_lock lock(mutex_);
    if (colorScheme_ == colorScheme) {
      return;
    }
    colorScheme_ = colorScheme;
  }
  notify();
}

void WindowState::setAccessibility(const Accessibility& accessibility) {
  {
    std::scoped_lock lock(mutex_);
    if (accessibility_ == accessibility) {
      return;
    }
    accessibility_ = accessibility;
  }
  notify();
}

void WindowState::setScrollbars(facebook::react::Size scrollbars) {
  {
    std::scoped_lock lock(mutex_);
    if (scrollbars_ == scrollbars) {
      return;
    }
    scrollbars_ = scrollbars;
  }
  notify();
}

void WindowState::addObserver(std::weak_ptr<Observer> observer) const {
  std::scoped_lock lock(mutex_);
  std::erase_if(
      observers_, [](const auto& existing) { return existing.expired(); });
  observers_.push_back(std::move(observer));
}

void WindowState::notify() {
  std::vector<std::shared_ptr<Observer>> observers;
  {
    std::scoped_lock lock(mutex_);
    for (const auto& observer : observers_) {
      if (auto strongObserver = observer.lock()) {
        observers.push_back(std::move(strongObserver));
      }
    }
  }
  for (const auto& observer : observers) {
    observer->windowStateChanged(*this);
  }
}

} // namespace rngtk
