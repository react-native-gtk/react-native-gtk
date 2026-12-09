#pragma once

#include "app/Windows.h"

#include <gtk/gtk.h>
#include <jsinspector-modern/tracing/FrameTimingSequence.h>
#include <rngtk/GRef.h>

#include <functional>
#include <memory>
#include <optional>
#include <vector>

namespace rngtk {

// The frames of a React Native DevTools recording, as Android's
// FrameTimingsObserver and iOS's RCTFrameTimingsObserver report them: each
// frame the active window draws, from its frame clock, with a screenshot of
// the window when the recording asks for them, from creating it until it goes.
// It only listens to the clock, which stays idle while nothing draws: DevTools
// shows the time between as idle frames. Screenshots encode as JPEG, one at a
// time, in glycin's sandbox; a frame drawn meanwhile waits, and one drawn
// after it takes its place, as on Android and iOS. Main thread only.
class FrameTimingsObserver
    : public Windows::Observer,
      public std::enable_shared_from_this<FrameTimingsObserver> {
 public:
  using FrameTimingSequence =
      facebook::react::jsinspector_modern::tracing::FrameTimingSequence;

  // One that follows `windows`' active window, and gives each frame to
  // `record`, from the main loop, as the inspector starts recording while it
  // holds the lock that recording a frame takes.
  static std::shared_ptr<FrameTimingsObserver> create(
      const std::shared_ptr<const Windows>& windows,
      bool screenshotsEnabled,
      std::function<void(FrameTimingSequence)> record);

  FrameTimingsObserver(
      bool screenshotsEnabled,
      std::function<void(FrameTimingSequence)> record);
  ~FrameTimingsObserver() override;

  // The active window may have changed, as one hides before it closes.
  void windowsChanged(const Windows& windows) override;

 private:
  // A window's pixels, in RGB.
  struct Pixels {
    GRef<GBytes, g_bytes_unref> bytes;
    int width;
    int height;
    gsize stride;
  };
  // A frame, with its window's pixels.
  struct Shot {
    FrameTimingSequence frame;
    Pixels pixels;
  };
  struct Encoding;

  // Listens to `widget`'s frame clock, or to none.
  void follow(GtkWidget* widget);
  static void onAfterPaint(GdkFrameClock* clock, gpointer data);
  void onFrame(
      facebook::react::HighResTimeStamp begin,
      facebook::react::HighResTimeStamp end,
      facebook::react::HighResDuration vsyncInterval);
  // The followed window's pixels, rendered at one pixel to a point.
  std::optional<Pixels> capture() const;
  void encode(Shot shot);
  static void onEncoded(GObject* source, GAsyncResult* result, gpointer data);
  void warnOnce(const GError* error);
  void emit(FrameTimingSequence frame);

  const bool screenshotsEnabled_;
  const std::function<void(FrameTimingSequence)> record_;
  uint64_t nextFrameId_{0};
  // The window it follows, which it leaves as the window hides, before it
  // goes, and its frame clock.
  GtkWidget* widget_{nullptr};
  GdkFrameClock* frameClock_{nullptr};
  gulong afterPaintId_{0};
  // Cancels the encoding when the recording ends.
  GCancellable* cancellable_{g_cancellable_new()};
  bool encoding_{false};
  // The frame drawn while one encodes, which encodes next.
  std::optional<Shot> waiting_;
  // Whether a screenshot failed to encode.
  bool warned_{false};
  // The frames to record, from the main loop's next iteration, with the
  // source that does, which holds `this` until the destructor removes it.
  std::vector<FrameTimingSequence> toRecord_;
  guint recordSource_{0};
};

} // namespace rngtk
