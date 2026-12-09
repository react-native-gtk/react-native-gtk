#pragma once

#include "app/Windows.h"

#include <gtk/gtk.h>

#include <chrono>
#include <functional>
#include <memory>
#include <mutex>

namespace rngtk {

// Calls a function on each frame of the active window's frame clock, from
// start to stop, with the frame's time, as Android's Choreographer calls
// animations back: another window's once that one hides, as a hidden window's
// clock stops. Nothing ticks while stopped, so the clock of an idle app stays
// idle. Start and stop on any thread, which never waits for a frame; the
// function runs on the main thread, and may stop it.
class FrameCallback : public std::enable_shared_from_this<FrameCallback>,
                      public Windows::Observer {
 public:
  // One that follows `windows`' active window.
  static std::shared_ptr<FrameCallback> create(
      std::shared_ptr<const Windows> windows);

  explicit FrameCallback(std::shared_ptr<const Windows> windows)
      : windows_(std::move(windows)) {}

  using OnFrame = std::function<void(std::chrono::microseconds frameTime)>;

  void start(OnFrame&& onFrame);
  // Once it returns on the main thread, the function runs no more; on another
  // thread, a frame already running may still end.
  void stop();

  // The active window may have changed, as one hides before it closes.
  void windowsChanged(const Windows& windows) override;

 private:
  void updateTickCallback();
  // Ticks on the active window while there is a function to call, and not
  // otherwise. Main thread.
  void update();
  static gboolean
  onTick(GtkWidget* widget, GdkFrameClock* frameClock, gpointer data);

  const std::shared_ptr<const Windows> windows_;
  std::mutex mutex_;
  OnFrame onFrame_;
  // Main thread only: the window it ticks on, which it leaves as the window
  // hides, before it goes.
  GtkWidget* widget_{nullptr};
  guint tickId_{0};
  bool isInFrame_{false};
};

} // namespace rngtk
