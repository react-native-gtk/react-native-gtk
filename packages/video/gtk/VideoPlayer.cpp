#include "VideoPlayer.h"

#include <algorithm>
#include <cmath>
#include <utility>

namespace rngtk::video {

namespace {

constexpr double kNanosecondsPerSecond = 1e9;

// The players destroyed that haven't stopped yet. Main thread only.
int stoppingPlayers = 0;

// GstPlay's `time` in seconds, or 0 if it doesn't know it.
double secondsOf(GstClockTime time) {
  return GST_CLOCK_TIME_IS_VALID(time)
      ? static_cast<double>(time) / kNanosecondsPerSecond
      : 0;
}

// GTK's paintable `sink`, wrapped in GStreamer's GL sink bin where GTK draws
// with GL, so frames stay on the GPU, as the sink's docs ask.
GstElement* videoSinkOf(GstElement* sink, GdkPaintable* paintable) {
  g_autoptr(GdkGLContext) context = nullptr;
  g_object_get(paintable, "gl-context", &context, nullptr);
  if (context == nullptr) {
    return sink;
  }
  GstElement* bin = gst_element_factory_make("glsinkbin", nullptr);
  if (bin == nullptr) {
    return sink;
  }
  g_object_set(bin, "sink", sink, nullptr);
  return bin;
}

// What the sound goes through: scaletempo, which keeps its pitch at any rate,
// and a volume, which the player sets. Null if either is missing.
GstElement* createAudioFilter() {
  return gst_parse_bin_from_description_full(
      "scaletempo ! volume name=volume",
      TRUE,
      nullptr,
      GST_PARSE_FLAG_FATAL_ERRORS,
      nullptr);
}

} // namespace

VideoPlayer::VideoPlayer(Callbacks callbacks)
    : callbacks_(std::move(callbacks)), play_(gst_play_new(nullptr)) {
  // The player reports the time itself, at an interval that changes as it
  // plays, which GstPlay's configuration can't.
  GstStructure* config = gst_play_get_config(play_);
  gst_play_config_set_position_update_interval(config, 0);
  gst_play_config_set_seek_accurate(config, TRUE);
  gst_play_set_config(play_, config);
  // GstPlay's playbin3.
  g_autoptr(GstElement) pipeline = gst_play_get_pipeline(play_);
  paintableSink_ = gst_element_factory_make("gtk4paintablesink", nullptr);
  if (paintableSink_ != nullptr) {
    gst_object_ref_sink(paintableSink_);
    g_object_get(paintableSink_, "paintable", &paintable_, nullptr);
    g_object_set(
        pipeline,
        "video-sink",
        videoSinkOf(paintableSink_, paintable_),
        nullptr);
    g_signal_connect(
        paintable_, "invalidate-size", G_CALLBACK(onSizeChanged), this);
  }
  if (GstElement* filter = createAudioFilter()) {
    volume_ = gst_bin_get_by_name(GST_BIN(filter), "volume");
    g_object_set(pipeline, "audio-filter", filter, nullptr);
  }
  loop_ = new std::atomic<bool>(false);
  g_signal_connect_data(
      pipeline,
      "about-to-finish",
      G_CALLBACK(+[](GstElement* playbin, std::atomic<bool>* loop) {
        // Its URI is still the one it plays, until it is given the next.
        g_autofree char* uri = nullptr;
        if (*loop) {
          g_object_get(playbin, "uri", &uri, nullptr);
        }
        if (uri != nullptr) {
          g_object_set(playbin, "uri", uri, nullptr);
        }
      }),
      loop_,
      +[](gpointer loop, GClosure* /*closure*/) {
        delete static_cast<std::atomic<bool>*>(loop);
      },
      G_CONNECT_DEFAULT);
  g_autoptr(GstBus) bus = gst_play_get_message_bus(play_);
  gst_bus_add_watch(bus, onBusMessage, this);
}

VideoPlayer::~VideoPlayer() {
  stopTimeTimer();
  g_autoptr(GstBus) bus = gst_play_get_message_bus(play_);
  gst_bus_remove_watch(bus);
  if (paintable_ != nullptr) {
    g_signal_handlers_disconnect_by_data(paintable_, this);
    g_clear_object(&paintable_);
  }
  gst_clear_object(&volume_);
  // GstPlay stops its pipeline on its own thread as it is disposed, while
  // the main loop goes on serving GTK's sink, which then goes there.
  struct Stopping {
    GstPlay* play;
    GstElement* paintableSink;
  };
  ++stoppingPlayers;
  g_thread_unref(g_thread_new(
      "rngtk-video-stop",
      +[](gpointer data) -> gpointer {
        gst_clear_object(&static_cast<Stopping*>(data)->play);
        g_idle_add(
            +[](gpointer data) -> gboolean {
              auto* stopping = static_cast<Stopping*>(data);
              gst_clear_object(&stopping->paintableSink);
              delete stopping;
              --stoppingPlayers;
              return G_SOURCE_REMOVE;
            },
            data);
        return nullptr;
      },
      new Stopping{play_, paintableSink_}));
}

void VideoPlayer::waitUntilStopped() {
  while (stoppingPlayers > 0) {
    g_main_context_iteration(nullptr, TRUE);
  }
}

GdkPaintable* VideoPlayer::frames() const {
  return loaded_ && !error_ ? paintable_ : nullptr;
}

void VideoPlayer::setUri(const std::string& uri) {
  if (uri == uri_) {
    return;
  }
  uri_ = uri;
  reset();
  load();
  report();
}

void VideoPlayer::play() {
  if (playing_) {
    return;
  }
  playing_ = true;
  // GstPlay plays an ended stream from its start, and loads one that can't
  // seek again, as a media player's button does; one that failed loads
  // again.
  if (error_) {
    reset();
    load();
  } else {
    ended_ = false;
    applyPlaying();
  }
  report();
}

void VideoPlayer::pause() {
  if (playing_) {
    playing_ = false;
    applyPlaying();
    report();
  }
}

void VideoPlayer::seek(double seconds) {
  if (playUri_.empty() || error_ || !std::isfinite(seconds)) {
    return;
  }
  pendingSeek_ = seconds;
  if (loaded_) {
    seekToPending();
  }
}

void VideoPlayer::setLoop(bool loop) {
  *loop_ = loop;
}

void VideoPlayer::setMuted(bool muted) {
  muted_ = muted;
  if (volume_ != nullptr) {
    g_object_set(volume_, "mute", muted, nullptr);
  }
  report();
}

void VideoPlayer::setVolume(double volume) {
  if (volume_ != nullptr) {
    g_object_set(volume_, "volume", volume, nullptr);
  }
}

void VideoPlayer::setPlaybackRate(double rate) {
  if (rate > 0 && rate != rate_) {
    rate_ = rate;
    gst_play_set_rate(play_, rate);
  }
}

void VideoPlayer::setTimeUpdateInterval(int milliseconds) {
  if (milliseconds != timeUpdateInterval_) {
    timeUpdateInterval_ = milliseconds;
    stopTimeTimer();
    updateTimeTimer();
  }
}

gboolean
VideoPlayer::onBusMessage(GstBus* /*bus*/, GstMessage* message, gpointer data) {
  static_cast<VideoPlayer*>(data)->handleMessage(message);
  return G_SOURCE_CONTINUE;
}

void VideoPlayer::onSizeChanged(GdkPaintable* /*paintable*/, gpointer data) {
  auto* player = static_cast<VideoPlayer*>(data);
  if (player->loaded_) {
    player->readNaturalSize();
    player->report();
  }
}

void VideoPlayer::handleMessage(GstMessage* message) {
  // What it played before, or since it failed, says nothing more.
  const char* uri = gst_play_is_play_message(message)
      ? gst_play_message_get_uri(message)
      : nullptr;
  if (uri == nullptr || uri != playUri_ || error_) {
    return;
  }
  GstPlayMessage type;
  gst_play_message_parse_type(message, &type);
  switch (type) {
    case GST_PLAY_MESSAGE_STATE_CHANGED: {
      // Its BUFFERING state comes with seeks too, where nothing buffers.
      GstPlayState state;
      gst_play_message_parse_state_changed(message, &state);
      if (state == GST_PLAY_STATE_PAUSED || state == GST_PLAY_STATE_PLAYING) {
        if (!loaded_) {
          loaded_ = true;
          readNaturalSize();
        }
        if (pendingSeek_) {
          seekToPending();
        } else {
          readTime();
        }
      }
      report();
      updateTimeTimer();
      break;
    }
    // A network stream pauses until it has buffered enough.
    case GST_PLAY_MESSAGE_BUFFERING: {
      guint percent = 0;
      gst_play_message_parse_buffering(message, &percent);
      buffering_ = percent < 100;
      report();
      updateTimeTimer();
      break;
    }
    case GST_PLAY_MESSAGE_DURATION_CHANGED:
    case GST_PLAY_MESSAGE_SEEK_DONE:
      if (loaded_) {
        readTime();
        report();
      }
      break;
    case GST_PLAY_MESSAGE_END_OF_STREAM:
      ended_ = true;
      playing_ = false;
      updateTimeTimer();
      readTime();
      report();
      break;
    case GST_PLAY_MESSAGE_ERROR: {
      g_autoptr(GError) error = nullptr;
      gst_play_message_parse_error(message, &error, nullptr);
      error_ =
          error != nullptr ? error->message : "GStreamer failed to play it";
      playing_ = false;
      updateTimeTimer();
      report();
      break;
    }
    default:
      break;
  }
}

void VideoPlayer::reset() {
  stopTimeTimer();
  loaded_ = false;
  ended_ = false;
  buffering_ = false;
  pendingSeek_.reset();
  error_.reset();
  naturalWidth_ = 0;
  naturalHeight_ = 0;
  currentTime_ = 0;
  duration_ = 0;
  reportedState_.reset();
}

void VideoPlayer::load() {
  playUri_.clear();
  if (uri_.empty()) {
    gst_play_stop(play_);
    return;
  }
  if (paintable_ == nullptr || volume_ == nullptr) {
    error_ = paintable_ == nullptr
        ? "GStreamer's GTK 4 sink, gtk4paintablesink, is not installed"
        : "GStreamer's scaletempo and volume elements are not installed";
    playing_ = false;
    return;
  }
  g_autofree char* fileUri = uri_.starts_with('/')
      ? gst_filename_to_uri(uri_.c_str(), nullptr)
      : nullptr;
  playUri_ = fileUri != nullptr ? fileUri : uri_;
  gst_play_set_uri(play_, playUri_.c_str());
  applyPlaying();
}

void VideoPlayer::applyPlaying() {
  if (playUri_.empty() || error_) {
    return;
  }
  if (playing_) {
    gst_play_play(play_);
  } else {
    gst_play_pause(play_);
  }
  updateTimeTimer();
}

void VideoPlayer::seekToPending() {
  // Within its duration: a stream that doesn't say it seeks to its start.
  const double seconds = std::clamp(
      *std::exchange(pendingSeek_, std::nullopt),
      0.0,
      secondsOf(gst_play_get_duration(play_)));
  // GstPlay pauses an ended stream at its start, where the seek moves it.
  if (ended_) {
    ended_ = false;
    gst_play_pause(play_);
  }
  gst_play_seek(
      play_, static_cast<GstClockTime>(seconds * kNanosecondsPerSecond));
  report();
}

void VideoPlayer::readNaturalSize() {
  naturalWidth_ = gdk_paintable_get_intrinsic_width(paintable_);
  naturalHeight_ = gdk_paintable_get_intrinsic_height(paintable_);
}

void VideoPlayer::report() {
  using Status = VideoPlayerState::Status;
  Status status = Status::Ready;
  if (uri_.empty()) {
    status = Status::Idle;
  } else if (error_) {
    status = Status::Error;
  } else if (!loaded_ || buffering_) {
    status = Status::Loading;
  }
  const VideoPlayerState state{
      .uri = uri_,
      .status = status,
      .error = error_.value_or(""),
      .playing = playing_,
      .ended = ended_,
      .muted = muted_,
      .naturalWidth = naturalWidth_,
      .naturalHeight = naturalHeight_,
      .currentTime = currentTime_,
      .duration = duration_,
  };
  if (state != reportedState_) {
    reportedState_ = state;
    callbacks_.onState(state);
  }
  if (frames() != reportedFrames_) {
    reportedFrames_ = frames();
    callbacks_.onFrames();
  }
}

void VideoPlayer::readTime() {
  // GstPlay keeps the duration, and asks the pipeline where it is.
  currentTime_ = secondsOf(gst_play_get_position(play_));
  duration_ = secondsOf(gst_play_get_duration(play_));
}

void VideoPlayer::updateTimeTimer() {
  const bool updates = playing_ && !buffering_ && loaded_ && !ended_ &&
      !error_ && timeUpdateInterval_ > 0;
  if (!updates) {
    stopTimeTimer();
  } else if (timeTimer_ == 0) {
    timeTimer_ = g_timeout_add(
        static_cast<guint>(timeUpdateInterval_), onTimeTimer, this);
  }
}

void VideoPlayer::stopTimeTimer() {
  g_clear_handle_id(&timeTimer_, g_source_remove);
}

gboolean VideoPlayer::onTimeTimer(gpointer data) {
  auto* player = static_cast<VideoPlayer*>(data);
  player->readTime();
  player->report();
  return G_SOURCE_CONTINUE;
}

} // namespace rngtk::video
