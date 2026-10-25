#pragma once

#include <functional>

namespace rngtk {

// Shows a React instance's LogBox, React Native's errors and warnings in
// development, as Android's LogBoxDialogSurfaceDelegate does: React Native's
// LogBox app runs in a surface of its own, over the app's, while LogBox shows
// it, as the app's own may be what failed. Each instance has its own, as each
// of Android's LogBox modules has. Main thread only.
class LogBoxSurface {
 public:
  // `showSurface` starts the LogBox app's surface and shows it over the
  // app's; `hideSurface` hides and stops it.
  LogBoxSurface(
      std::function<void()> showSurface,
      std::function<void()> hideSurface);

  void show();
  void hide();
  // Hides LogBox for good, as its instance is replaced: what that instance
  // still asks for is dropped.
  void close();

 private:
  std::function<void()> showSurface_;
  std::function<void()> hideSurface_;
  bool showing_{false};
  bool closed_{false};
};

} // namespace rngtk
