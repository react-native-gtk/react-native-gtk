#pragma once

#include <react/renderer/scheduler/SurfaceDelegate.h>

#include <atomic>
#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// Shows LogBox, React Native's errors and warnings in development, as
// Android's LogBoxDialogSurfaceDelegate does: React Native's LogBox app runs
// in a surface of its own, over the app's, while LogBox shows it, as the app's
// own may be what failed. ReactCxxPlatform's LogBoxModule calls it on the
// JavaScript thread; the surface starts and stops on the main thread.
class LogBoxSurface : public facebook::react::SurfaceDelegate,
                      public std::enable_shared_from_this<LogBoxSurface> {
 public:
  // `showSurface` starts the LogBox app's surface and shows it over the
  // app's; `hideSurface` hides and stops it. Both run on the main thread.
  LogBoxSurface(
      std::function<void()> showSurface,
      std::function<void()> hideSurface);

  void createContentView(std::string appKey) override;
  bool isContentViewReady() override;
  void destroyContentView() override;
  void show() override;
  void hide() override;
  bool isShowing() override;

 private:
  // Shows or hides the surface on the main thread, while this lasts.
  void updateOnMain(bool show);

  std::function<void()> showSurface_;
  std::function<void()> hideSurface_;
  // What the JavaScript thread asks; the surface follows on the main thread.
  std::atomic<bool> ready_{false};
  std::atomic<bool> showing_{false};
};

} // namespace rngtk
