#pragma once

#include <react/renderer/graphics/Size.h>

namespace rngtk {

// What one of the app's windows reports, as React Native's DeviceInfo and
// AppState modules and the window module have it: its size and the
// screen's, its scale, and whether it is active, maximized or full screen.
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

  bool operator==(const WindowState& other) const = default;
};

} // namespace rngtk
