#include "VideoPlayerModule.h"

#include "VideoPlayers.h"

#include <rngtk/MainThread.h>

#include <atomic>
#include <utility>

namespace rngtk::video {

using namespace facebook;
using namespace facebook::react;

namespace {

const char* statusName(VideoPlayerState::Status status) {
  switch (status) {
    case VideoPlayerState::Status::Idle:
      return "idle";
    case VideoPlayerState::Status::Loading:
      return "loading";
    case VideoPlayerState::Status::Ready:
      return "ready";
    case VideoPlayerState::Status::Error:
      return "error";
  }
  return "idle";
}

} // namespace

VideoPlayerModule::VideoPlayerModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeVideoPlayerCxxSpec(std::move(jsInvoker)) {}

VideoPlayerModule::~VideoPlayerModule() {
  runOnMainThread([ids = std::move(ids_)] {
    for (int id : ids) {
      VideoPlayers::shared().release(id);
    }
  });
}

int VideoPlayerModule::createPlayer(jsi::Runtime& /*rt*/) {
  // Unique in the process, as VideoPlayers is, whatever the instance.
  static std::atomic<int> lastId = 0;
  const int id = ++lastId;
  ids_.insert(id);
  // The player calls back on the main thread, maybe once the module is gone:
  // its events go on to the JavaScript thread, which runs nothing once the
  // instance, and the module with it, is gone, as the instance's JavaScript
  // thread stops before it is destroyed.
  VideoPlayer::Callbacks callbacks{
      .onState =
          [this, id, invoker = jsInvoker_](const VideoPlayerState& state) {
            invoker->invokeAsync([this, id, state] {
              emitOnState(
                  PlayerStateEvent{
                      .id = id,
                      .uri = state.uri,
                      .status = statusName(state.status),
                      .error = state.error,
                      .playing = state.playing,
                      .ended = state.ended,
                      .naturalWidth = state.naturalWidth,
                      .naturalHeight = state.naturalHeight,
                      .currentTime = state.currentTime,
                      .duration = state.duration});
            });
          },
  };
  runOnMainThread([id, callbacks = std::move(callbacks)]() mutable {
    VideoPlayers::shared().create(id, std::move(callbacks));
  });
  return id;
}

void VideoPlayerModule::release(jsi::Runtime& /*rt*/, int id) {
  if (ids_.erase(id) > 0) {
    runOnMainThread([id] { VideoPlayers::shared().release(id); });
  }
}

void VideoPlayerModule::setSource(
    jsi::Runtime& /*rt*/,
    int id,
    const std::string& uri) {
  withPlayer(id, [uri](VideoPlayer& player) { player.setUri(uri); });
}

void VideoPlayerModule::play(jsi::Runtime& /*rt*/, int id) {
  withPlayer(id, [](VideoPlayer& player) { player.play(); });
}

void VideoPlayerModule::pause(jsi::Runtime& /*rt*/, int id) {
  withPlayer(id, [](VideoPlayer& player) { player.pause(); });
}

void VideoPlayerModule::seek(jsi::Runtime& /*rt*/, int id, double seconds) {
  withPlayer(id, [seconds](VideoPlayer& player) { player.seek(seconds); });
}

void VideoPlayerModule::setLoop(jsi::Runtime& /*rt*/, int id, bool loop) {
  withPlayer(id, [loop](VideoPlayer& player) { player.setLoop(loop); });
}

void VideoPlayerModule::setMuted(jsi::Runtime& /*rt*/, int id, bool muted) {
  withPlayer(id, [muted](VideoPlayer& player) { player.setMuted(muted); });
}

void VideoPlayerModule::setVolume(jsi::Runtime& /*rt*/, int id, double volume) {
  withPlayer(id, [volume](VideoPlayer& player) { player.setVolume(volume); });
}

void VideoPlayerModule::setPlaybackRate(
    jsi::Runtime& /*rt*/,
    int id,
    double rate) {
  withPlayer(id, [rate](VideoPlayer& player) { player.setPlaybackRate(rate); });
}

void VideoPlayerModule::setTimeUpdateInterval(
    jsi::Runtime& /*rt*/,
    int id,
    int milliseconds) {
  withPlayer(id, [milliseconds](VideoPlayer& player) {
    player.setTimeUpdateInterval(milliseconds);
  });
}

void VideoPlayerModule::withPlayer(
    int id,
    std::function<void(VideoPlayer&)> method) {
  if (!ids_.contains(id)) {
    return;
  }
  runOnMainThread([id, method = std::move(method)] {
    if (VideoPlayer* player = VideoPlayers::shared().find(id)) {
      method(*player);
    }
  });
}

} // namespace rngtk::video
