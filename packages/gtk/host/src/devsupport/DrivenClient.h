#pragma once

#include <gtk/gtk.h>

#include <cstdint>
#include <functional>
#include <memory>
#include <optional>

struct wl_registry;
struct rngtk_driven_v1;

namespace rngtk {

// The app's side of rngtk_driven_v1 (protocols/rngtk-driven-v1.xml), in
// development builds: on the automation tool's compositor, which alone offers
// it, the app says when it has drawn its first views, and, asked, when it has
// settled.
//
// Asked, once GDK has handled the input the compositor sent before, it waits
// in rounds: JavaScript runs what was queued for it, events and the renders
// they cause, and the mounts they committed (ReactHost's
// runWhenJavaScriptIdle); then no timer is due within 300 ms, no mount waits
// and no image loads, or it waits for them and starts again; then every
// window draws, and once that frame has reached the compositor, the round
// ends. A round in which nothing was committed is the last: the app says it
// has settled. When its time is up, it says what it still waited for.
// Network requests in flight are said, never waited for.
class DrivenClient {
 public:
  // What settling reads of the app.
  struct Probes {
    std::function<void(std::function<void()> task)> runWhenJavaScriptIdle;
    // On the monotonic clock.
    std::function<std::optional<gint64>()> nextTimerFireTime;
    // How many transactions React has committed so far.
    std::function<uint64_t()> commitCount;
    std::function<bool()> hasPendingMounts;
    std::function<bool()> imagesLoading;
    std::function<bool()> networkInFlight;
  };

  // Binds the protocol's global, if the compositor offers it: call before
  // the app's window shows, so the compositor knows before it maps that the
  // app will say when it is ready.
  explicit DrivenClient(Probes probes);
  ~DrivenClient();
  DrivenClient(const DrivenClient&) = delete;
  DrivenClient& operator=(const DrivenClient&) = delete;

  // Says the app is ready once the surface has drawn React's first views.
  void start(GtkWidget* surfaceView);

  // What the protocol's listeners reach. Internal.
  struct State;

 private:
  std::shared_ptr<State> state_;
};

} // namespace rngtk
