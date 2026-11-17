#pragma once

#include <gst/play/play.h>
#include <gtk/gtk.h>

#include <atomic>
#include <functional>
#include <optional>
#include <string>

namespace rngtk::video {

// What a player says of itself, which it reports as it changes: once it has
// loaded, every time update interval while it plays, once a seek has
// finished, as its duration changes, as it pauses and ends, and as it loads
// another URI.
struct VideoPlayerState {
  enum class Status {
    // Nothing to play.
    Idle,
    // Loading, or buffering what it needs to play on.
    Loading,
    // It shows its frame, and plays if it's playing.
    Ready,
    Error,
  };

  // The URI it plays, as it was given, which its state is of.
  std::string uri;
  Status status = Status::Idle;
  // GStreamer's message, with Status::Error.
  std::string error;
  // From play() until pause(), its end or an error.
  bool playing = false;
  // At its end, until it plays or seeks again.
  bool ended = false;
  bool muted = false;
  // In pixels, as it shows, or 0 by 0 until it shows a frame.
  int naturalWidth = 0;
  int naturalHeight = 0;
  // Where it is, in seconds.
  double currentTime = 0;
  // Its length in seconds, or 0 until the stream says.
  double duration = 0;

  bool operator==(const VideoPlayerState& other) const = default;
};

// Plays a URI with GStreamer's GstPlay into GTK's paintable sink, whose
// paintable shows its frames, which any number of GtkPictures show. GstPlay
// changes the pipeline's state, loads and seeks on a thread of its own, and
// the player never calls what could wait for the pipeline: GTK's sink waits
// for the main thread as the pipeline sets it up, while holding locks the
// pipeline's state changes take. Main thread only: it watches GstPlay's
// messages on the main loop, where it calls back.
class VideoPlayer {
 public:
  struct Callbacks {
    std::function<void(const VideoPlayerState& state)> onState;
    // What frames() returns changed.
    std::function<void()> onFrames;
  };

  explicit VideoPlayer(Callbacks callbacks);
  // Hands GstPlay to a thread of its own, which stops it, as stopping waits
  // for the pipeline, and GTK's sink back to the main thread, where it goes.
  ~VideoPlayer();

  VideoPlayer(const VideoPlayer&) = delete;
  VideoPlayer& operator=(const VideoPlayer&) = delete;

  // Runs the main loop until the players destroyed have stopped, as the app
  // ends: GTK's sink runs what it asks of the main thread on its own threads
  // once the main loop no longer runs.
  static void waitUntilStopped();

  // What shows its frames, from when it has loaded until it fails or loads
  // another URI, or null: GTK's paintable sink draws black without a frame.
  GdkPaintable* frames() const;

  // Loads `uri`, an http(s) or file URI or a file's path, from its start, or
  // nothing for an empty one. It stays playing or paused.
  void setUri(const std::string& uri);
  // Plays, once it has loaded or buffered enough: from its start if it has
  // ended, and loading it again if it has failed.
  void play();
  void pause();
  // Moves to `seconds`, within its duration, once it has loaded, unless the
  // stream can't seek. Seeks asked while one runs make one, to the last.
  void seek(double seconds);
  void setLoop(bool loop);
  void setMuted(bool muted);
  void setVolume(double volume);
  // Above 0, which a seek from where it is applies.
  void setPlaybackRate(double rate);
  void setTimeUpdateInterval(int milliseconds);

 private:
  static gboolean onBusMessage(GstBus* bus, GstMessage* message, gpointer data);
  static void onSizeChanged(GdkPaintable* paintable, gpointer data);
  void handleMessage(GstMessage* message);
  // Forgets what it knew of what it played, as it loads again.
  void reset();
  // Gives GstPlay the URI, from its start, or stops it without one.
  void load();
  // Asks GstPlay to play or pause, as playing says.
  void applyPlaying();
  // Seeks to the pending seek, within its duration.
  void seekToPending();
  // Reads the size the paintable shows its frames at.
  void readNaturalSize();
  // Reads where it is and its length.
  void readTime();
  // Reports what changed of the state and the frames.
  void report();
  void updateTimeTimer();
  void stopTimeTimer();
  static gboolean onTimeTimer(gpointer data);

  const Callbacks callbacks_;
  GstPlay* const play_;
  // GTK's paintable sink and its paintable, or null if the sink is missing.
  // The sink goes on the main thread, as its paintable must.
  GstElement* paintableSink_ = nullptr;
  GdkPaintable* paintable_ = nullptr;
  // The audio filter's volume, which sets the volume without the playbin's
  // locks, or null if GStreamer's elements are missing.
  GstElement* volume_ = nullptr;
  // Whether the playbin plays its URI again, without a gap, as it is about
  // to finish it. Read on a streaming thread. The playbin owns it.
  std::atomic<bool>* loop_ = nullptr;
  std::string uri_;
  // The URI GstPlay plays, whose messages it takes.
  std::string playUri_;
  bool playing_ = false;
  bool muted_ = false;
  double rate_ = 1;
  bool loaded_ = false;
  bool ended_ = false;
  // A network stream pauses until it has buffered enough.
  bool buffering_ = false;
  // Where to seek once it has loaded.
  std::optional<double> pendingSeek_;
  // GStreamer's message once it has failed.
  std::optional<std::string> error_;
  int naturalWidth_ = 0;
  int naturalHeight_ = 0;
  double currentTime_ = 0;
  double duration_ = 0;
  int timeUpdateInterval_ = 250;
  guint timeTimer_ = 0;
  // What it reported last, or nothing since it loaded, as each load reports
  // its state, which JavaScript may have guessed otherwise.
  std::optional<VideoPlayerState> reportedState_;
  GdkPaintable* reportedFrames_ = nullptr;
};

} // namespace rngtk::video
