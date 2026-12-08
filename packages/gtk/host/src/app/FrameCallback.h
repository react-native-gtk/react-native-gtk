#pragma once

#include "app/Windows.h"

#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <mutex>

namespace rngtk {

// Calls a function on each frame of the active window's frame clock, from
// start to stop, as Android's Choreographer calls animations back: another
// window's once that one hides, as a hidden window's clock stops. Nothing
// ticks while stopped, so the clock of an idle app stays idle. Start and stop
// on any thread; the function runs on the main thread, and may stop it.
class FrameCallback : public std::enable_shared_from_this<FrameCallback>,
                      public Windows::Observer {
 public:
  // One that follows `windows`' active window.
  static std::shared_ptr<FrameCallback> create(
      std::shared_ptr<const Windows> windows);

  explicit FrameCallback(std::shared_ptr<const Windows> windows)
      : windows_(std::move(windows)) {}

  void start(std::function<void()>&& onFrame);
  // Once it returns, the function runs no more, even if it was running on
  // another thread.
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
  std::recursive_mutex mutex_;
  std::function<void()> onFrame_;
  // Main thread only: the window it ticks on, which it leaves as the window
  // hides, before it goes.
  GtkWidget* widget_{nullptr};
  guint tickId_{0};
  bool isInFrame_{false};
};

} // namespace rngtk
