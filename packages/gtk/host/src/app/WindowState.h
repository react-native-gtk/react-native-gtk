#pragma once

#include <React/Graphics.h>

namespace rngtk {

// What one of the app's windows reports, as React Native's DeviceInfo and
// AppState modules and the window module have it: its size and the
// screen's, its scale, whether it is active, maximized or full screen, and
// whether it has a title bar.
// What the desktop gives the whole app is its DesktopSettings.
struct WindowState {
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

  Metrics metrics;
  Activity activity{Activity::Background};
  Placement placement;
  // Which it has or not from when it is created.
  bool titleBar{true};

  bool operator==(const WindowState& other) const = default;
};

} // namespace rngtk
