#pragma once

#include "app/WindowState.h"

#include <gtk/gtk.h>
#include <react/renderer/core/ReactPrimitives.h>

#include <memory>
#include <mutex>
#include <optional>
#include <vector>

namespace rngtk {

class AppWindow;

// The app's windows, each by the ID of the surface it shows, as JavaScript
// knows it by its root tag, with its state; most recently focused first, as
// GtkApplication orders them. The active window is the most recently
// focused that shows, as iOS's key window, which Dimensions reports. The host
// changes them on the main thread; the modules and the views read their
// states on any thread, and hear of changes.
class Windows {
 public:
  // Where the host's context container holds them, as a
  // std::shared_ptr<const Windows>.
  static constexpr char kContextContainerKey[] = "RNGtkWindows";

  class Observer {
   public:
    virtual ~Observer() = default;
    // A window opened or closed, or its state changed. On the main thread.
    virtual void windowsChanged(const Windows& windows) = 0;
  };

  struct Entry {
    facebook::react::SurfaceId surfaceId;
    WindowState state;
  };

  // Any thread.
  std::optional<WindowState> state(facebook::react::SurfaceId surfaceId) const;
  // The active window, or nothing while none is open.
  std::optional<Entry> active() const;
  // Every window, most recently focused first.
  std::vector<Entry> all() const;
  // Held weakly, so an observer goes when its owner lets it go.
  void addObserver(std::weak_ptr<Observer> observer) const;

  // Main thread.
  AppWindow* window(facebook::react::SurfaceId surfaceId) const;
  AppWindow* activeWindow() const;
  // The state of the window `widget` is in, or nothing.
  std::optional<WindowState> windowStateOf(GtkWidget* widget) const;

  // The host's, as its windows open, change and close. A window opens as
  // the most recently focused, as GtkApplication adds it, and becomes it
  // again as it becomes active.
  void add(
      facebook::react::SurfaceId surfaceId,
      AppWindow* window,
      const WindowState& state);
  void update(facebook::react::SurfaceId surfaceId, const WindowState& state);
  void remove(facebook::react::SurfaceId surfaceId);

 private:
  struct Window {
    facebook::react::SurfaceId surfaceId;
    AppWindow* window;
    WindowState state;
  };

  // Call with the mutex held: the window showing `surfaceId`, and the active
  // window, if any.
  const Window* find(facebook::react::SurfaceId surfaceId) const;
  const Window* findActive() const;
  void notify();

  mutable std::mutex mutex_;
  std::vector<Window> windows_;
  // Observing changes nothing of the windows.
  mutable std::vector<std::weak_ptr<Observer>> observers_;
};

} // namespace rngtk
