#pragma once

#include <react/renderer/graphics/Size.h>

#include <memory>
#include <mutex>
#include <vector>

namespace rngtk {

// What React Native's DeviceInfo and AppState modules, and the window module,
// report about one of the app's windows: its size and the screen's, its
// scale, and whether it is active, maximized or full screen. What the desktop
// gives the whole app is its DesktopSettings. The host sets it on the main
// thread as these change; the modules and the views read it on any thread,
// and hear of changes.
class WindowState {
 public:
  // Where the host's context container holds it, as a
  // std::shared_ptr<const WindowState>.
  static constexpr char kContextContainerKey[] = "RNGtkWindowState";

  struct Metrics {
    facebook::react::Size window;
    facebook::react::Size screen;
    // Device pixels per logical pixel.
    float scale{1};

    bool operator==(const Metrics& other) const = default;
  };

  // As React Native names them: active while the window has the focus,
  // inactive while it is visible without it, background while it is not
  // visible.
  enum class Activity { Active, Inactive, Background };

  // Whether the window is maximized and full screen, as GtkWindow's
  // maximized and fullscreened properties say.
  struct Placement {
    bool maximized{false};
    bool fullscreen{false};

    bool operator==(const Placement& other) const = default;
  };

  class Observer {
   public:
    virtual ~Observer() = default;
    // On the main thread.
    virtual void windowStateChanged(const WindowState& state) = 0;
  };

  Metrics metrics() const;
  Activity activity() const;
  Placement placement() const;

  void setMetrics(const Metrics& metrics);
  void setActivity(Activity activity);
  void setPlacement(Placement placement);

  // Held weakly, so an observer goes when its owner lets it go.
  void addObserver(std::weak_ptr<Observer> observer) const;

 private:
  void notify();

  mutable std::mutex mutex_;
  Metrics metrics_;
  Activity activity_{Activity::Active};
  Placement placement_;
  // Observing changes nothing of the state.
  mutable std::vector<std::weak_ptr<Observer>> observers_;
};

} // namespace rngtk
