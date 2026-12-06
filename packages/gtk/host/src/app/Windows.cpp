#include "app/Windows.h"

#include "app/AppWindow.h"

#include <algorithm>

namespace rngtk {

using facebook::react::SurfaceId;

std::optional<WindowState> Windows::state(SurfaceId surfaceId) const {
  std::scoped_lock lock(mutex_);
  const auto* window = find(surfaceId);
  return window != nullptr ? std::optional(window->state) : std::nullopt;
}

std::optional<Windows::Entry> Windows::active() const {
  std::scoped_lock lock(mutex_);
  const auto* active = findActive();
  if (active == nullptr) {
    return std::nullopt;
  }
  return Entry{.surfaceId = active->surfaceId, .state = active->state};
}

std::vector<Windows::Entry> Windows::all() const {
  std::scoped_lock lock(mutex_);
  std::vector<Entry> entries;
  entries.reserve(windows_.size());
  for (const auto& each : windows_) {
    entries.push_back({.surfaceId = each.surfaceId, .state = each.state});
  }
  return entries;
}

void Windows::addObserver(std::weak_ptr<Observer> observer) const {
  std::scoped_lock lock(mutex_);
  std::erase_if(
      observers_, [](const auto& existing) { return existing.expired(); });
  observers_.push_back(std::move(observer));
}

AppWindow* Windows::window(SurfaceId surfaceId) const {
  std::scoped_lock lock(mutex_);
  const auto* window = find(surfaceId);
  return window != nullptr ? window->window : nullptr;
}

AppWindow* Windows::activeWindow() const {
  std::scoped_lock lock(mutex_);
  const auto* active = findActive();
  return active != nullptr ? active->window : nullptr;
}

std::optional<WindowState> Windows::windowStateOf(GtkWidget* widget) const {
  GtkRoot* root = gtk_widget_get_root(widget);
  std::scoped_lock lock(mutex_);
  for (const auto& each : windows_) {
    if (GTK_ROOT(each.window->window()) == root) {
      return each.state;
    }
  }
  return std::nullopt;
}

void Windows::add(
    SurfaceId surfaceId,
    AppWindow* window,
    const WindowState& state) {
  {
    std::scoped_lock lock(mutex_);
    windows_.insert(
        windows_.begin(),
        {.surfaceId = surfaceId, .window = window, .state = state});
  }
  notify();
}

void Windows::update(SurfaceId surfaceId, const WindowState& state) {
  {
    std::scoped_lock lock(mutex_);
    auto window = std::ranges::find(windows_, surfaceId, &Window::surfaceId);
    if (window == windows_.end() || window->state == state) {
      return;
    }
    window->state = state;
    // The most recently focused, as GtkApplication moves a window that
    // becomes active to the front.
    if (state.activity == WindowState::Activity::Active) {
      std::rotate(windows_.begin(), window, window + 1);
    }
  }
  notify();
}

void Windows::remove(SurfaceId surfaceId) {
  {
    std::scoped_lock lock(mutex_);
    std::erase_if(windows_, [surfaceId](const Window& window) {
      return window.surfaceId == surfaceId;
    });
  }
  notify();
}

const Windows::Window* Windows::find(SurfaceId surfaceId) const {
  auto window = std::ranges::find(windows_, surfaceId, &Window::surfaceId);
  return window != windows_.end() ? &*window : nullptr;
}

const Windows::Window* Windows::findActive() const {
  auto shown = std::ranges::find_if(windows_, [](const Window& window) {
    return window.state.activity != WindowState::Activity::Background;
  });
  if (shown != windows_.end()) {
    return &*shown;
  }
  return windows_.empty() ? nullptr : &windows_.front();
}

void Windows::notify() {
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
    observer->windowsChanged(*this);
  }
}

} // namespace rngtk
